import { HttpClientError, getHeaderInt } from '@/api'
import { type TErrorResponse } from '@/types'

import { type TPostsConflict, type TPostsError, type TPostsErrorKind } from './types'

const isApiError = (error: unknown): error is HttpClientError<TErrorResponse> =>
  error instanceof HttpClientError

const getErrorLiteral = (error: HttpClientError<TErrorResponse>): string | null => {
  const data = error.response?.data

  return typeof data?.error === 'string' ? data.error : null
}

const kindByStatus = (error: HttpClientError<TErrorResponse>): TPostsErrorKind => {
  const status = error.response?.status

  if (status === 400) {
    return 'invalid'
  }

  if (status === 403) {
    return 'forbidden'
  }

  if (status === 404) {
    return 'notFound'
  }

  if (status === 409 && getErrorLiteral(error) === 'post is not deleted') {
    return 'notDeleted'
  }

  return status === 413 ? 'tooLarge' : 'server'
}

/**
Maps a transport failure to a small serializable kind; raw errors never enter Redux.
*/
export const mapPostsError = (error: unknown): TPostsError => {
  if (!isApiError(error) || error.response?.status === undefined) {
    return { kind: 'network', message: null }
  }

  const kind = kindByStatus(error)

  return { kind, message: kind === 'invalid' ? getErrorLiteral(error) : null }
}

/**
 * A 409 is classified by the frozen body literal first; `X-Current-Version`
 * only supplies the server version. Header presence is a fallback for a
 * stripped body, never the primary signal.
 */
export const classifyPostConflict = (error: unknown): TPostsConflict | null => {
  if (!isApiError(error) || error.response?.status !== 409) {
    return null
  }

  const literal = getErrorLiteral(error)
  const currentVersion = getHeaderInt(error.response.headers, 'x-current-version')

  if (literal === 'version conflict') {
    return { reason: 'version', currentVersion }
  }

  if (literal === 'slug already exists') {
    return { reason: 'slug', currentVersion: null }
  }

  return currentVersion === null
    ? { reason: 'slug', currentVersion: null }
    : { reason: 'version', currentVersion }
}

export const isNotFoundError = (error: unknown): boolean =>
  isApiError(error) && error.response?.status === 404

/**
Restore answers 409 `post is not deleted` when the post is already live.
*/
export const isPostNotDeletedError = (error: unknown): boolean =>
  isApiError(error) &&
  error.response?.status === 409 &&
  getErrorLiteral(error) === 'post is not deleted'
