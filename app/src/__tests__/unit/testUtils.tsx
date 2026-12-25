import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { render } from '@testing-library/react'
import { ThemeProvider } from '@gravity-ui/uikit'
import { Provider } from 'react-redux'
import { type ReactElement, type ReactNode } from 'react'

import { setUnauthorizedHandler } from '@/api'
import { authSlice, expireSession } from '@/store/slices/Auth'
import { postsSlice } from '@/store/slices/Posts'

const rootReducer = combineReducers({
  auth: authSlice.reducer,
  posts: postsSlice.reducer,
})

export const createTestStore = () => {
  const store = configureStore({
    reducer: rootReducer,
    devTools: false,
  })

  setUnauthorizedHandler(() => {
    store.dispatch(expireSession())
  })

  return store
}

export type TTestStore = ReturnType<typeof createTestStore>

export const captureRejection = async (promise: Promise<unknown>): Promise<unknown> => {
  try {
    return await promise
  } catch (error_) {
    return error_
  }
}

export const renderWithStore = (ui: ReactElement, store: TTestStore) => {
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <ThemeProvider theme="light">{children}</ThemeProvider>
    </Provider>
  )

  return { store, ...render(ui, { wrapper: Wrapper }) }
}
