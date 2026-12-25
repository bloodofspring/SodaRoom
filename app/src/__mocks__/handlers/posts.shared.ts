import { HttpResponse } from 'msw'

import { type TPostListItem, type TPostListResponse, type TPostStatus } from '@/types'

import {
  MOCK_MAX_CONTENT_BYTES,
  findMockPost,
  getMockWriteFailure,
  isMockSessionActive,
} from '../fixtures/mockDb'
import { type TMockPostRecord, byteLength } from '../fixtures/records'

export const POST_STATUSES: TPostStatus[] = ['published', 'draft', 'private']

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

export const jsonError = (error: string, status: number, headers?: Record<string, string>) =>
  HttpResponse.json({ error }, { status, headers })

export const isPostStatus = (value: unknown): value is TPostStatus =>
  POST_STATUSES.includes(value as TPostStatus)

export const parseId = (raw: unknown): number | null => {
  const value = Number(raw)

  return Number.isSafeInteger(value) && value > 0 ? value : null
}

const getPagingError = (limit: number, offset: number): string | null => {
  const checks = [
    {
      isValid: Number.isSafeInteger(limit) && limit >= 1 && limit <= MAX_LIMIT,
      message: 'limit: must be between 1 and 100',
    },
    {
      isValid: Number.isSafeInteger(offset) && offset >= 0,
      message: 'offset: must be a non-negative integer',
    },
  ]
  const failed = checks.find((check) => !check.isValid)

  return failed?.message ?? null
}

export const parsePaging = (url: URL): { limit: number; offset: number } | { error: string } => {
  const limitRaw = url.searchParams.get('limit')
  const offsetRaw = url.searchParams.get('offset')
  const limit = limitRaw === null ? DEFAULT_LIMIT : Number(limitRaw)
  const offset = offsetRaw === null ? 0 : Number(offsetRaw)
  const error = getPagingError(limit, offset)

  return error === null ? { limit, offset } : { error }
}

export const toListResponse = (
  items: TPostListItem[],
  limit: number,
  offset: number,
): TPostListResponse => ({
  items: items.slice(offset, offset + limit),
  total: items.length,
  limit,
  offset,
})

export const requireSession = (): Response | null =>
  isMockSessionActive() ? null : jsonError('invalid credentials', 401)

const WRITE_FAILURE_MESSAGES = { 403: 'forbidden', 500: 'internal error' } as const

export const writeFailureResponse = (): Response | null => {
  const failure = getMockWriteFailure()

  return failure === null ? null : jsonError(WRITE_FAILURE_MESSAGES[failure], failure)
}

export const tooLargeResponse = (content: string): Response | null =>
  byteLength(content) > MOCK_MAX_CONTENT_BYTES ? jsonError('request body too large', 413) : null

export const findVisibleRecord = (id: number | null): TMockPostRecord | null => {
  if (id === null) {
    return null
  }

  const record = findMockPost(id)

  if (!record) {
    return null
  }

  return isMockSessionActive() || record.post.status === 'published' ? record : null
}
