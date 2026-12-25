/* eslint-disable no-param-reassign -- RTK reducers mutate Immer drafts by contract */
import { createAsyncThunk, createSlice, type Dispatch, type PayloadAction } from '@reduxjs/toolkit'

import { AuthApiMethods, HttpClientError } from '@/api'
import { resetPosts } from '@/store/slices/Posts'
import { type TLoginRequest, type TSessionResponse } from '@/types'

import { type TAuthErrorKind, type TAuthState } from './types'
import { isInternalReturnPath, parseRetryAfterSeconds, signInErrorKindByStatus } from './utils'

const initialState: TAuthState = {
  status: 'unknown',
  actor: null,
  transition: 'idle',
  error: {
    kind: null,
    retryAfterSeconds: null,
    expiredNotice: false,
    hydrationNotice: false,
  },
  returnTo: null,
}

type TAuthRootState = { auth: TAuthState }

type TSignInReject = {
  kind: TAuthErrorKind
  retryAfterSeconds: number | null
}

type TSignInResult = {
  actor: TSessionResponse
  returnTo: string | null
}

const resetAuthError = (state: TAuthState): void => {
  state.error = {
    kind: null,
    retryAfterSeconds: null,
    expiredNotice: false,
    hydrationNotice: false,
  }
}

/**
 * Boot hydration: one `GET /auth/me` after the MSW gate. A 401 resolves to
 * `null` inside the service; anything else rejects and fails closed.
 */
export const hydrateSession = createAsyncThunk<
  TSessionResponse | null,
  void,
  { state: TAuthRootState }
>('auth/hydrateSession', async (_, { getState }) => {
  const { auth } = getState()

  return auth.status === 'unknown' ? AuthApiMethods.fetchSession() : auth.actor
})

/**
 * Sign-in: `POST /auth/login` (204), then `GET /auth/me` for the actor.
 * Credentials stay in the request body only. A 204 followed by a null `/me`
 * (cross-origin cookie rejection) must not produce an authenticated session
 * with a null actor.
 */
export const signIn = createAsyncThunk<
  TSignInResult,
  TLoginRequest,
  { state: TAuthRootState; rejectValue: TSignInReject }
>('auth/signIn', async (credentials, { dispatch, getState, rejectWithValue }) => {
  try {
    await AuthApiMethods.signIn(credentials)
  } catch (error_) {
    const status = error_ instanceof HttpClientError ? (error_.response?.status ?? null) : null
    const kind = signInErrorKindByStatus(status)
    const headers = error_ instanceof HttpClientError ? error_.response?.headers : undefined

    return rejectWithValue({
      kind,
      retryAfterSeconds: kind === 'locked' ? parseRetryAfterSeconds(headers) : null,
    })
  }

  const { returnTo } = getState().auth

  let actor: TSessionResponse | null = null

  try {
    actor = await AuthApiMethods.fetchSession()
  } catch {
    // A network failure after a successful login is treated as a failed session.
  }

  if (!actor) {
    return rejectWithValue({ kind: 'network', retryAfterSeconds: null })
  }

  dispatch(resetPosts())

  return { actor, returnTo }
})

/**
 * Sign-out is fail-open: local auth and posts state are cleared on 204, on 401
 * and on a network/5xx failure. The server-side session may survive until it
 * expires; the UI cannot revoke what the server did not confirm.
 */
export const signOut = createAsyncThunk<void, void>('auth/signOut', async (_, { dispatch }) => {
  try {
    await AuthApiMethods.signOut()
  } catch {
    // Fail-open: the local session is cleared regardless of the server answer.
  }

  dispatch(resetPosts())
})

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    /**
    Claim-guard: only an authenticated session can expire.
    */
    sessionExpired(state) {
      if (state.status !== 'authenticated') {
        return
      }

      state.status = 'unauthenticated'
      state.actor = null
      state.transition = 'logout'
      state.error = {
        kind: null,
        retryAfterSeconds: null,
        expiredNotice: true,
        hydrationNotice: false,
      }
    },
    /**
    Explicit local reset after sign-out or a completed session transition.
    */
    resetAuth(state) {
      state.status = 'unauthenticated'
      state.actor = null
      state.transition = 'idle'
      resetAuthError(state)
      state.returnTo = null
    },
    recordReturnTo(state, action: PayloadAction<string>) {
      if (isInternalReturnPath(action.payload)) {
        state.returnTo = action.payload
      }
    },
    clearReturnTo(state) {
      state.returnTo = null
    },
    clearSignInError(state) {
      state.error = { ...state.error, kind: null, retryAfterSeconds: null }
    },
    /**
    Consume the one-shot session-expired notice after `/login` has rendered it.
    */
    consumeExpiredNotice(state) {
      state.error = { ...state.error, expiredNotice: false }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrateSession.fulfilled, (state, action) => {
        if (state.status !== 'unknown') {
          return
        }

        if (action.payload) {
          state.status = 'authenticated'
          state.actor = action.payload
        } else {
          state.status = 'unauthenticated'
        }
      })
      .addCase(hydrateSession.rejected, (state) => {
        if (state.status !== 'unknown') {
          return
        }

        // Fail-closed with exactly one network notice (AC-19).
        state.status = 'unauthenticated'
        state.error = {
          kind: 'network',
          retryAfterSeconds: null,
          expiredNotice: false,
          hydrationNotice: true,
        }
      })
      .addCase(signIn.pending, (state) => {
        state.transition = 'login'
        resetAuthError(state)
      })
      .addCase(signIn.fulfilled, (state, action) => {
        state.status = 'authenticated'
        state.actor = action.payload.actor
        state.transition = 'idle'
        state.returnTo = action.payload.returnTo
        resetAuthError(state)
      })
      .addCase(signIn.rejected, (state, action) => {
        if (state.status !== 'authenticated') {
          state.status = 'unauthenticated'
        }

        state.transition = 'idle'
        state.error = {
          kind: action.payload?.kind ?? 'network',
          retryAfterSeconds: action.payload?.retryAfterSeconds ?? null,
          expiredNotice: false,
          hydrationNotice: false,
        }
      })
      .addCase(signOut.pending, (state) => {
        state.transition = 'logout'
      })
      .addCase(signOut.fulfilled, (state) => {
        state.status = 'unauthenticated'
        state.actor = null
        state.transition = 'idle'
        resetAuthError(state)
        state.returnTo = null
      })
      .addCase(signOut.rejected, (state) => {
        state.status = 'unauthenticated'
        state.actor = null
        state.transition = 'idle'
      })
  },
})

export const {
  clearReturnTo,
  clearSignInError,
  consumeExpiredNotice,
  recordReturnTo,
  resetAuth,
  sessionExpired,
} = authSlice.actions

/**
One thunk for AC-8 wiring and AC-24 naming: reset data, then expire auth.
*/
export const expireSession = () => (dispatch: Dispatch) => {
  dispatch(resetPosts())
  dispatch(sessionExpired())
}

export const authStatusSelector = (state: TAuthRootState) => state.auth.status
export const authActorSelector = (state: TAuthRootState) => state.auth.actor
export const authTransitionSelector = (state: TAuthRootState) => state.auth.transition
export const authErrorSelector = (state: TAuthRootState) => state.auth.error
export const authReturnToSelector = (state: TAuthRootState) => state.auth.returnTo
