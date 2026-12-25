import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { type TypedUseSelectorHook, useDispatch, useSelector } from 'react-redux'

import { setUnauthorizedHandler } from '@/api'
import { emptySlice } from '@/store/slices/EmptySlice'
import { authSlice, expireSession } from '@/store/slices/Auth'
import { postsSlice } from '@/store/slices/Posts'

const rootReducer = combineReducers({
  emptySlice: emptySlice.reducer,
  auth: authSlice.reducer,
  posts: postsSlice.reducer,
})

export const store = configureStore({
  reducer: rootReducer,
  devTools: process.env.NODE_ENV !== 'production',
})

// Store → API wiring: a propagated 401 expires the session (claim-guarded).
// eslint-disable-next-line unicorn/no-top-level-side-effects -- runs once at module init
setUnauthorizedHandler(() => {
  store.dispatch(expireSession())
})

export type TRootState = ReturnType<typeof store.getState>
export type TAppDispatch = typeof store.dispatch

export const useAppDispatch: () => TAppDispatch = useDispatch
export const useAppSelector: TypedUseSelectorHook<TRootState> = useSelector
