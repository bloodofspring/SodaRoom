import { fireEvent, screen, waitFor } from '@testing-library/react'
import { HttpResponse, delay, http } from 'msw'

import { AUTH_LOGOUT_ENDPOINT } from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import { setMockLogoutFailure, setMockSession } from '@/__mocks__/fixtures/mockDb'
import { signIn } from '@/store/slices/Auth'
import { LogoutControl } from '@/ui/components/LogoutControl'

import { createTestStore, renderWithStore } from '../testUtils'

const mockReplace = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn() }),
}))

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'bypass' })
})

beforeEach(() => {
  mockReplace.mockReset()
})

afterEach(() => {
  resetServerMocks()
})

afterAll(() => {
  server.close()
})

const authenticate = (store: ReturnType<typeof createTestStore>) => {
  store.dispatch(
    signIn.fulfilled({ actor: { id: 1, role: 'admin' }, returnTo: null }, 'test', {
      identifier: 'admin',
      password: 'admin',
    }),
  )
}

describe('LogoutControl', () => {
  it('renders nothing for an anonymous session', () => {
    const store = createTestStore()

    renderWithStore(<LogoutControl />, store)

    expect(screen.queryByTestId('logout-control')).not.toBeInTheDocument()
  })

  it('clears the session and lands on /login', async () => {
    setMockSession(true)

    const store = createTestStore()

    authenticate(store)
    renderWithStore(<LogoutControl />, store)

    fireEvent.click(screen.getByTestId('logout-control'))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(store.getState().auth.status).toBe('unauthenticated')
  })

  it('keeps the control focusable and aria-busy while logging out', async () => {
    setMockSession(true)
    server.use(
      http.post(AUTH_LOGOUT_ENDPOINT, async () => {
        await delay(100)

        return new HttpResponse(null, { status: 204 })
      }),
    )

    const store = createTestStore()

    authenticate(store)
    renderWithStore(<LogoutControl />, store)

    const control = screen.getByTestId('logout-control')

    fireEvent.click(control)

    await waitFor(() => expect(control).toHaveAttribute('aria-busy', 'true'))
    expect(control).not.toBeDisabled()

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
  })

  it('still lands on /login when the server call fails', async () => {
    setMockSession(true)
    setMockLogoutFailure(500)

    const store = createTestStore()

    authenticate(store)
    renderWithStore(<LogoutControl />, store)

    fireEvent.click(screen.getByTestId('logout-control'))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(store.getState().auth.status).toBe('unauthenticated')
  })
})
