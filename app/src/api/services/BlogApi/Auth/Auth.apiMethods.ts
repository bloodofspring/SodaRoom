import { BlogApiClient } from '@/api/clients/BlogApiClient'
import { HttpClientError } from '@/lib/clients/HttpClient'
import { type TLoginRequest, type TSessionResponse } from '@/types'

import { AUTH_LOGIN_ENDPOINT, AUTH_LOGOUT_ENDPOINT, AUTH_ME_ENDPOINT } from './Auth.endpoints'

/**
 * Auth endpoints (E1–E3). All three mark a 401 as expected: boot hydration is
 * anonymous, invalid credentials are inline, and logout of an already anonymous
 * session is a success. The session cookie is never read or stored by JS.
 */
export const AuthApiMethods = {
  /**
  E1: `POST /auth/login` → 204 with no body.
  */
  signIn: async (credentials: TLoginRequest): Promise<void> => {
    await BlogApiClient.post(
      AUTH_LOGIN_ENDPOINT,
      { identifier: credentials.identifier, password: credentials.password },
      { skipUnauthorized: true },
    )
  },

  /**
  E2: `GET /auth/me` → the actor, or `null` for a 401 (anonymous boot).
  */
  fetchSession: async (): Promise<TSessionResponse | null> => {
    try {
      const response = await BlogApiClient.get<TSessionResponse>(AUTH_ME_ENDPOINT, {
        skipUnauthorized: true,
      })

      return response.data
    } catch (error_) {
      if (error_ instanceof HttpClientError && error_.response?.status === 401) {
        return null
      }

      throw error_
    }
  },

  /**
  E3: `POST /auth/logout` → 204; a 401 means the session is already gone.
  */
  signOut: async (): Promise<void> => {
    try {
      await BlogApiClient.post(AUTH_LOGOUT_ENDPOINT, undefined, { skipUnauthorized: true })
    } catch (error_) {
      if (error_ instanceof HttpClientError && error_.response?.status === 401) {
        return
      }

      throw error_
    }
  },
}
