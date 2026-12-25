import { screen } from '@testing-library/react'

import { AuthGuard } from '@/ui/components/AuthGuard'
import { authSlice, signIn } from '@/store/slices/Auth'

import { createTestStore, renderWithStore } from '../testUtils'

const mockReplace = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn() }),
  usePathname: () => '/posts/1/edit',
}))

beforeEach(() => {
  mockReplace.mockReset()
})

describe('AuthGuard', () => {
  it('renders a neutral busy shell while the session is unknown', () => {
    const store = createTestStore()

    renderWithStore(
      <AuthGuard>
        <div>protected content</div>
      </AuthGuard>,
      store,
    )

    expect(screen.getByTestId('auth-hydration')).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('main')).not.toBeInTheDocument()
    expect(screen.queryByText('protected content')).not.toBeInTheDocument()
    expect(screen.queryByText('Войти')).not.toBeInTheDocument()
  })

  it('records returnTo and redirects when anonymous without rendering children', () => {
    const store = createTestStore()

    store.dispatch(authSlice.actions.resetAuth())

    renderWithStore(
      <AuthGuard>
        <div>protected content</div>
      </AuthGuard>,
      store,
    )

    expect(mockReplace).toHaveBeenCalledWith('/login')
    expect(store.getState().auth.returnTo).toBe('/posts/1/edit')
    expect(screen.queryByText('protected content')).not.toBeInTheDocument()
    expect(screen.getByTestId('auth-redirecting')).toBeInTheDocument()
  })

  it('renders children only for an authenticated session', () => {
    const store = createTestStore()

    store.dispatch(
      signIn.fulfilled({ actor: { id: 1, role: 'admin' }, returnTo: null }, 'test', {
        identifier: 'admin',
        password: 'admin',
      }),
    )

    renderWithStore(
      <AuthGuard>
        <div>protected content</div>
      </AuthGuard>,
      store,
    )

    expect(screen.getByText('protected content')).toBeInTheDocument()
    expect(mockReplace).not.toHaveBeenCalled()
  })
})
