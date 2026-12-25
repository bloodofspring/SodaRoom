import { API_BASE_URL, IS_API_MOCKING_ENABLED } from '@/config'
import { initHttpClient } from '@/lib/clients/HttpClient'

const unauthorizedState: { handler: (() => void) | null } = { handler: null }

// The session travels as an httpOnly cookie, so every request is credentialed
// and no `Authorization` header is ever set.
export const BlogApiClient = initHttpClient({
  baseUrl: API_BASE_URL,
  isMockingEnabled: IS_API_MOCKING_ENABLED,
  withCredentials: true,
  onUnauthorized: () => {
    unauthorizedState.handler?.()
  },
})

// Store → API wiring: `store/index.ts` assigns `expireSession` after creation.
export const setUnauthorizedHandler = (handler: (() => void) | null): void => {
  unauthorizedState.handler = handler
}
