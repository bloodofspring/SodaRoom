import { getHeaderInt } from '@/api'

import { type TAuthErrorKind } from './types'

export const LOGIN_ROUTE = '/login'

export const PROTECTED_LANDING_ROUTE = '/posts'

/**
 * Only a bare internal path can be a return target: no absolute URL, no
 * protocol-relative `//host`, no backslash trick, and never `/login` itself.
 */
export const isInternalReturnPath = (value: string): boolean =>
  value.startsWith('/') &&
  !value.startsWith('//') &&
  !value.startsWith('/\\') &&
  value !== LOGIN_ROUTE &&
  !value.startsWith(`${LOGIN_ROUTE}/`) &&
  !value.startsWith(`${LOGIN_ROUTE}?`) &&
  !value.startsWith(`${LOGIN_ROUTE}#`)

/**
`Retry-After` is a non-negative integer in seconds for this API.
*/
export const parseRetryAfterSeconds = (
  headers: Record<string, string> | undefined,
): number | null => getHeaderInt(headers, 'retry-after')

export const signInErrorKindByStatus = (status: number | null): TAuthErrorKind => {
  if (status === 400 || status === 401) {
    return 'invalid'
  }

  if (status === 403) {
    return 'forbidden'
  }

  return status === 429 ? 'locked' : 'network'
}
