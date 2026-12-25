import { HttpResponse, http } from 'msw'

import { AUTH_LOGIN_ENDPOINT, AUTH_LOGOUT_ENDPOINT, AUTH_ME_ENDPOINT } from '@/api'
import { type TLoginRequest } from '@/types'

import {
  MOCK_ADMIN,
  MOCK_LOCKED_IDENTIFIER,
  MOCK_LOGIN,
  MOCK_RETRY_AFTER_SECONDS,
  getMockLogoutFailure,
  isMockSessionActive,
  setMockSession,
} from '../fixtures/mockDb'

const jsonError = (error: string, status: number, headers?: Record<string, string>) =>
  HttpResponse.json({ error }, { status, headers })

/**
 * The API session is an httpOnly cookie the browser cannot read. MSW cannot
 * emulate it either, so the mock session is a module flag shared by
 * `/login`, `/me` and `/logout` — never `document.cookie`.
 */
export const authHandlers = [
  http.post(AUTH_LOGIN_ENDPOINT, async ({ request }) => {
    const body = (await request.json()) as Partial<TLoginRequest>
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''

    if (identifier === '' || password === '') {
      return jsonError('identifier: is required', 400)
    }

    if (identifier === MOCK_LOCKED_IDENTIFIER) {
      return jsonError('too many login attempts', 429, {
        'Retry-After': String(MOCK_RETRY_AFTER_SECONDS),
      })
    }

    if (identifier === MOCK_LOGIN.identifier && password === MOCK_LOGIN.password) {
      setMockSession(true)

      return new HttpResponse(null, { status: 204 })
    }

    return jsonError('invalid credentials', 401)
  }),

  http.get(AUTH_ME_ENDPOINT, () =>
    isMockSessionActive()
      ? HttpResponse.json(MOCK_ADMIN, { status: 200 })
      : jsonError('invalid credentials', 401),
  ),

  http.post(AUTH_LOGOUT_ENDPOINT, () => {
    const failure = getMockLogoutFailure()

    if (failure === 403) {
      return jsonError('forbidden', 403)
    }

    if (failure === 500) {
      return jsonError('internal error', 500)
    }

    if (!isMockSessionActive()) {
      return jsonError('invalid credentials', 401)
    }

    setMockSession(false)

    return new HttpResponse(null, { status: 204 })
  }),
]
