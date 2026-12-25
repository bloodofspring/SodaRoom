import { HttpResponse, http } from 'msw'

import { AUTH_LOGIN_ENDPOINT, AUTH_LOGOUT_ENDPOINT, AUTH_ME_ENDPOINT, AuthApiMethods } from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import { setMockSession } from '@/__mocks__/fixtures/mockDb'

import { captureRejection } from '../testUtils'

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'bypass' })
})

afterEach(() => {
  resetServerMocks()
})

afterAll(() => {
  server.close()
})

describe('AuthApiMethods', () => {
  it('exposes the exact endpoint paths', () => {
    expect(AUTH_LOGIN_ENDPOINT).toBe('/api/v1/auth/login')
    expect(AUTH_ME_ENDPOINT).toBe('/api/v1/auth/me')
    expect(AUTH_LOGOUT_ENDPOINT).toBe('/api/v1/auth/logout')
  })

  it('signs in with 204 and no body', async () => {
    await expect(
      AuthApiMethods.signIn({ identifier: 'admin', password: 'admin' }),
    ).resolves.toBeUndefined()
  })

  it('rejects invalid credentials with one generic 401', async () => {
    await expect(
      AuthApiMethods.signIn({ identifier: 'admin', password: 'wrong' }),
    ).rejects.toMatchObject({
      response: { status: 401, data: { error: 'invalid credentials' } },
    })
  })

  it('surfaces the 429 Retry-After header', async () => {
    const error = await captureRejection(
      AuthApiMethods.signIn({ identifier: 'locked', password: 'whatever' }),
    )

    expect(error).toMatchObject({
      response: { status: 429, headers: { 'retry-after': '30' } },
    })
  })

  it('returns null from /auth/me for an anonymous 401', async () => {
    await expect(AuthApiMethods.fetchSession()).resolves.toBeNull()
  })

  it('returns the actor after a successful login', async () => {
    await AuthApiMethods.signIn({ identifier: 'admin', password: 'admin' })

    await expect(AuthApiMethods.fetchSession()).resolves.toEqual({ id: 1, role: 'admin' })
  })

  it('resolves logout on both 204 and 401', async () => {
    await expect(AuthApiMethods.signOut()).resolves.toBeUndefined()

    setMockSession(true)
    await expect(AuthApiMethods.signOut()).resolves.toBeUndefined()
  })

  it('rethrows a non-401 hydration failure', async () => {
    server.use(
      http.get(AUTH_ME_ENDPOINT, () =>
        HttpResponse.json({ error: 'internal error' }, { status: 500 }),
      ),
    )

    await expect(AuthApiMethods.fetchSession()).rejects.toMatchObject({
      response: { status: 500 },
    })
  })
})
