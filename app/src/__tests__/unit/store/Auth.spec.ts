/* eslint-disable max-lines -- one suite covers the whole Auth slice contract */
import { HttpResponse, delay, http } from 'msw'

import { AUTH_LOGIN_ENDPOINT, AUTH_ME_ENDPOINT } from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import { setMockLogoutFailure, setMockSession } from '@/__mocks__/fixtures/mockDb'
import {
  authSlice,
  clearReturnTo,
  expireSession,
  hydrateSession,
  isInternalReturnPath,
  recordReturnTo,
  sessionExpired,
  signIn,
  signOut,
} from '@/store/slices/Auth'
import { initEditor, postsSlice, setEditorDraft } from '@/store/slices/Posts'

import { createTestStore } from '../testUtils'

const actor = { id: 1, role: 'admin' as const }

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'bypass' })
})

afterEach(() => {
  resetServerMocks()
})

afterAll(() => {
  server.close()
})

describe('hydrateSession', () => {
  it('treats a boot 401 as anonymous without an error notice', async () => {
    const store = createTestStore()

    await store.dispatch(hydrateSession())

    expect(store.getState().auth.status).toBe('unauthenticated')
    expect(store.getState().auth.error.kind).toBeNull()
  })

  it('sets authenticated with the actor for a live session', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(hydrateSession())

    expect(store.getState().auth.status).toBe('authenticated')
    expect(store.getState().auth.actor).toEqual(actor)
  })

  it('fails closed with exactly one network notice on a 5xx', async () => {
    server.use(
      http.get(AUTH_ME_ENDPOINT, () =>
        HttpResponse.json({ error: 'internal error' }, { status: 500 }),
      ),
    )

    const store = createTestStore()

    await store.dispatch(hydrateSession())

    expect(store.getState().auth.status).toBe('unauthenticated')
    expect(store.getState().auth.error).toMatchObject({
      kind: 'network',
      hydrationNotice: true,
      expiredNotice: false,
    })
  })

  it('is idempotent once the status is settled', async () => {
    setMockSession(true)

    let calls = 0

    server.use(
      http.get(AUTH_ME_ENDPOINT, () => {
        calls += 1

        return HttpResponse.json(actor)
      }),
    )

    const store = createTestStore()

    await store.dispatch(hydrateSession())
    await store.dispatch(hydrateSession())

    expect(calls).toBe(1)
    expect(store.getState().auth.status).toBe('authenticated')
  })

  it('never overwrites a completed sign-out with a late hydration result', async () => {
    server.use(
      http.get(AUTH_ME_ENDPOINT, async () => {
        await delay(20)

        return HttpResponse.json(actor)
      }),
    )

    const store = createTestStore()
    const hydration = store.dispatch(hydrateSession())

    store.dispatch(authSlice.actions.resetAuth())
    await hydration

    expect(store.getState().auth.status).toBe('unauthenticated')
    expect(store.getState().auth.actor).toBeNull()
  })
})

describe('signIn', () => {
  it('authenticates and loads the actor, preserving the return path', async () => {
    const store = createTestStore()

    store.dispatch(recordReturnTo('/posts/5'))

    await store.dispatch(signIn({ identifier: 'admin', password: 'admin' }))

    expect(store.getState().auth.status).toBe('authenticated')
    expect(store.getState().auth.actor).toEqual(actor)
    expect(store.getState().auth.returnTo).toBe('/posts/5')
  })

  it('maps 401 to invalid, keeps the password out of state and clears nothing else', async () => {
    const store = createTestStore()

    await store.dispatch(signIn({ identifier: 'admin', password: 'secret-password' }))

    const state = store.getState().auth

    expect(state.status).toBe('unauthenticated')
    expect(state.error.kind).toBe('invalid')
    expect(JSON.stringify(state)).not.toContain('secret-password')
    expect(JSON.stringify(state)).not.toContain('password')
  })

  it('maps 429 to locked with Retry-After seconds', async () => {
    const store = createTestStore()

    await store.dispatch(signIn({ identifier: 'locked', password: 'x' }))

    expect(store.getState().auth.error).toMatchObject({
      kind: 'locked',
      retryAfterSeconds: 30,
    })
  })

  it('maps a 5xx to network', async () => {
    server.use(
      http.post(AUTH_LOGIN_ENDPOINT, () =>
        HttpResponse.json({ error: 'internal error' }, { status: 500 }),
      ),
    )

    const store = createTestStore()

    await store.dispatch(signIn({ identifier: 'admin', password: 'admin' }))

    expect(store.getState().auth.error.kind).toBe('network')
  })

  it('keeps unauthenticated when 204 login is followed by a null /me', async () => {
    server.use(
      http.post(AUTH_LOGIN_ENDPOINT, () => new HttpResponse(null, { status: 204 })),
      http.get(AUTH_ME_ENDPOINT, () =>
        HttpResponse.json({ error: 'invalid credentials' }, { status: 401 }),
      ),
    )

    const store = createTestStore()

    await store.dispatch(signIn({ identifier: 'admin', password: 'admin' }))

    expect(store.getState().auth.status).toBe('unauthenticated')
    expect(store.getState().auth.actor).toBeNull()
    expect(store.getState().auth.error.kind).toBe('network')
  })

  it('resets the previous posts state after a successful login', async () => {
    const store = createTestStore()

    store.dispatch(initEditor({ mode: 'create' }))
    store.dispatch(setEditorDraft({ title: 'draft from the previous session' }))

    await store.dispatch(signIn({ identifier: 'admin', password: 'admin' }))

    expect(store.getState().posts.editor.draft.title).toBe('')
  })
})

describe('signOut', () => {
  it('clears auth and posts on success', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(hydrateSession())
    store.dispatch(setEditorDraft({ title: 'unsaved' }))

    await store.dispatch(signOut())

    expect(store.getState().auth.status).toBe('unauthenticated')
    expect(store.getState().auth.actor).toBeNull()
    expect(store.getState().posts.editor.draft.title).toBe('')
  })

  it('fails open on a server error', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(hydrateSession())
    setMockLogoutFailure(500)

    await store.dispatch(signOut())

    expect(store.getState().auth.status).toBe('unauthenticated')
    expect(store.getState().auth.actor).toBeNull()
  })
})

describe('session expiry', () => {
  it('only claims from authenticated and collapses repeats', () => {
    const store = createTestStore()

    store.dispatch(sessionExpired())
    expect(store.getState().auth.status).toBe('unknown')

    store.dispatch(
      signIn.fulfilled({ actor, returnTo: null }, 'test', {
        identifier: 'admin',
        password: 'admin',
      }),
    )
    store.dispatch(sessionExpired())
    store.dispatch(sessionExpired())

    expect(store.getState().auth.status).toBe('unauthenticated')
    expect(store.getState().auth.error.expiredNotice).toBe(true)
    expect(store.getState().auth.actor).toBeNull()
  })

  it('expireSession also resets posts data', () => {
    const store = createTestStore()

    store.dispatch(
      signIn.fulfilled({ actor, returnTo: null }, 'test', {
        identifier: 'admin',
        password: 'admin',
      }),
    )
    store.dispatch(initEditor({ mode: 'create' }))
    store.dispatch(setEditorDraft({ title: 'stale' }))

    store.dispatch(expireSession())

    expect(store.getState().posts.editor.draft.title).toBe('')
    expect(store.getState().auth.error.expiredNotice).toBe(true)
  })
})

describe('returnTo', () => {
  it('accepts only a bare internal path', () => {
    expect(isInternalReturnPath('/posts/1')).toBe(true)
    expect(isInternalReturnPath('//evil.example')).toBe(false)
    expect(isInternalReturnPath(String.raw`/\evil.example`)).toBe(false)
    expect(isInternalReturnPath('https://evil.example')).toBe(false)
    expect(isInternalReturnPath('/login')).toBe(false)
    expect(isInternalReturnPath('/login?next=1')).toBe(false)
    expect(isInternalReturnPath('/loginfoo')).toBe(true)
  })

  it('records a valid path and clears it on demand', () => {
    const store = createTestStore()

    store.dispatch(recordReturnTo('//evil.example'))
    expect(store.getState().auth.returnTo).toBeNull()

    store.dispatch(recordReturnTo('/posts/2'))
    expect(store.getState().auth.returnTo).toBe('/posts/2')

    store.dispatch(clearReturnTo())
    expect(store.getState().auth.returnTo).toBeNull()
  })
})

describe('posts reset action', () => {
  it('resetPosts restores the initial posts state', () => {
    const store = createTestStore()

    store.dispatch(setEditorDraft({ title: 'x' }))
    store.dispatch(postsSlice.actions.resetPosts())

    expect(store.getState().posts.editor.draft).toEqual({
      title: '',
      slug: '',
      status: 'draft',
      content: '',
    })
  })
})
