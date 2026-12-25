import { fireEvent, screen, waitFor } from '@testing-library/react'
import { HttpResponse, delay, http } from 'msw'

import { AUTH_LOGIN_ENDPOINT } from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import { setMockSession } from '@/__mocks__/fixtures/mockDb'
import { LoginPage } from '@/ui/pages/LoginPage'
import { recordReturnTo, sessionExpired, signIn } from '@/store/slices/Auth'

import { createTestStore, renderWithStore } from '../testUtils'

const mockReplace = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn() }),
}))

const fillForm = (identifier: string, password: string) => {
  const identifierInput = screen.getByLabelText<HTMLInputElement>('Логин')
  const passwordInput = screen.getByLabelText<HTMLInputElement>('Пароль')

  fireEvent.change(identifierInput, { target: { value: identifier } })
  fireEvent.change(passwordInput, { target: { value: password } })

  return passwordInput
}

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

describe('LoginPage', () => {
  it('validates required fields before any request', () => {
    const store = createTestStore()

    renderWithStore(<LoginPage />, store)

    fireEvent.submit(screen.getByTestId('login-form'))

    expect(screen.getByText('Укажите логин')).toBeInTheDocument()
    expect(screen.getByText('Укажите пароль')).toBeInTheDocument()
    expect(screen.getByLabelText('Логин')).toBeInTheDocument()
    expect(store.getState().auth.error.kind).toBeNull()
  })

  it('marks both fields required and focuses the password when only it is empty', () => {
    const store = createTestStore()

    renderWithStore(<LoginPage />, store)

    const identifier = screen.getByLabelText<HTMLInputElement>('Логин')
    const password = screen.getByLabelText<HTMLInputElement>('Пароль')

    expect(identifier).toBeRequired()
    expect(password).toBeRequired()

    fireEvent.change(identifier, { target: { value: 'admin' } })
    fireEvent.submit(screen.getByTestId('login-form'))

    expect(password).toHaveFocus()
    expect(screen.getByText('Укажите пароль')).toBeInTheDocument()
  })

  it('focuses the identifier when it is the invalid field', () => {
    const store = createTestStore()

    renderWithStore(<LoginPage />, store)

    const identifier = screen.getByLabelText<HTMLInputElement>('Логин')

    fireEvent.submit(screen.getByTestId('login-form'))

    expect(identifier).toHaveFocus()
  })

  it('announces and focuses the invalid-credentials alert', async () => {
    const store = createTestStore()

    renderWithStore(<LoginPage />, store)

    fillForm('admin', 'wrong-password')
    fireEvent.submit(screen.getByTestId('login-form'))

    const alert = await screen.findByTestId('login-error-invalid')

    expect(alert).toHaveAttribute('role', 'alert')

    await waitFor(() => expect(alert).toHaveFocus())
  })

  it('keeps the submit enabled and aria-busy while the login request is in flight', async () => {
    setMockSession(true)
    server.use(
      http.post(AUTH_LOGIN_ENDPOINT, async () => {
        await delay(100)

        return new HttpResponse(null, { status: 204 })
      }),
    )

    const store = createTestStore()

    renderWithStore(<LoginPage />, store)

    fillForm('admin', 'admin')

    const submit = screen.getByTestId('login-submit')

    fireEvent.click(submit)

    await waitFor(() => expect(submit).toHaveAttribute('aria-busy', 'true'))
    expect(submit).not.toBeDisabled()

    await waitFor(() => expect(store.getState().auth.status).toBe('authenticated'))
  })

  it('shows one generic invalid-credentials message and clears the password', async () => {
    const store = createTestStore()
    renderWithStore(<LoginPage />, store)
    const passwordInput = fillForm('admin', 'wrong-password')

    fireEvent.submit(screen.getByTestId('login-form'))

    expect(await screen.findByTestId('login-error-invalid')).toBeInTheDocument()
    await waitFor(() => expect(passwordInput.value).toBe(''))
    expect(JSON.stringify(store.getState().auth)).not.toContain('wrong-password')
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('renders a mm:ss countdown and disables submit while locked', async () => {
    const store = createTestStore()
    renderWithStore(<LoginPage />, store)

    fillForm('locked', 'x')
    fireEvent.submit(screen.getByTestId('login-form'))

    expect(await screen.findByTestId('login-error-locked')).toBeInTheDocument()
    expect(screen.getByTestId('login-error-locked-hint')).toHaveTextContent('00:30')
    expect(screen.getByTestId('login-error-locked-hint')).not.toHaveAttribute('aria-live')
    expect(screen.getByTestId('login-submit')).toBeDisabled()
  })

  it('shows deployment/CORS copy on a 403', async () => {
    server.use(
      http.post(AUTH_LOGIN_ENDPOINT, () =>
        HttpResponse.json({ error: 'forbidden' }, { status: 403 }),
      ),
    )

    const store = createTestStore()

    renderWithStore(<LoginPage />, store)

    fillForm('admin', 'admin')
    fireEvent.submit(screen.getByTestId('login-form'))

    const alert = await screen.findByTestId('login-error-forbidden')

    expect(alert).toHaveAttribute('role', 'alert')
    expect(alert).toHaveTextContent('настройкам доступа (CORS/Origin)')
  })

  it('shows a retryable network message on a 5xx', async () => {
    server.use(
      http.post(AUTH_LOGIN_ENDPOINT, () =>
        HttpResponse.json({ error: 'internal error' }, { status: 500 }),
      ),
    )

    const store = createTestStore()
    renderWithStore(<LoginPage />, store)

    fillForm('admin', 'admin')
    fireEvent.submit(screen.getByTestId('login-form'))

    expect(await screen.findByTestId('login-error-network')).toBeInTheDocument()
  })

  it('redirects once to returnTo after a successful login', async () => {
    const store = createTestStore()

    store.dispatch(recordReturnTo('/posts/7'))

    renderWithStore(<LoginPage />, store)

    fillForm('admin', 'admin')
    fireEvent.submit(screen.getByTestId('login-form'))

    await waitFor(() => expect(store.getState().auth.status).toBe('authenticated'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/posts/7'))
    expect(mockReplace).toHaveBeenCalledTimes(1)
    expect(await screen.findByTestId('login-redirecting')).toBeInTheDocument()
  })

  it('renders the session-expired notice once and consumes the flag after it appears', async () => {
    const store = createTestStore()

    store.dispatch(
      signIn.fulfilled({ actor: { id: 1, role: 'admin' }, returnTo: null }, 'test', {
        identifier: 'admin',
        password: 'admin',
      }),
    )
    store.dispatch(sessionExpired())

    renderWithStore(<LoginPage />, store)

    const notice = screen.getByTestId('login-notice-expired')

    expect(notice).toBeInTheDocument()

    await waitFor(() => expect(store.getState().auth.error.expiredNotice).toBe(false))
    expect(screen.getByTestId('login-notice-expired')).toBeInTheDocument()
  })
})
