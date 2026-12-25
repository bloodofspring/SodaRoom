import { type TSessionResponse } from '@/types'

export type TAuthStatus = 'unknown' | 'authenticated' | 'unauthenticated'

export type TAuthTransition = 'idle' | 'login' | 'logout'

/**
`invalid` covers 400/401; `locked` is the 429 throttle; the rest is network/5xx.
*/
export type TAuthErrorKind = 'invalid' | 'locked' | 'network' | 'forbidden'

export type TAuthErrorState = {
  kind: TAuthErrorKind | null
  retryAfterSeconds: number | null
  expiredNotice: boolean
  hydrationNotice: boolean
}

/**
Client session state: no credential or cookie material is ever stored here.
*/
export type TAuthState = {
  status: TAuthStatus
  actor: TSessionResponse | null
  transition: TAuthTransition
  error: TAuthErrorState
  returnTo: string | null
}
