/* eslint-disable no-param-reassign -- the in-memory MSW database is intentionally
   mutable state shared by handlers; records are mutated in place. */
import {
  type TPostListItem,
  type TRevisionListItem,
  type TRevisionResponse,
  type TRevisionSource,
  type TSessionResponse,
} from '@/types'

import { type TMockPostRecord, byteLength, nowIso, slugify, stripToExcerpt } from './records'
import { seedMockPosts } from './seed'

export const MOCK_ADMIN: TSessionResponse = { id: 1, role: 'admin' }
export const MOCK_LOGIN = { identifier: 'admin', password: 'admin' }

/**
Any password with this identifier returns the throttled 429 branch.
*/
export const MOCK_LOCKED_IDENTIFIER = 'locked'

export const MOCK_RETRY_AFTER_SECONDS = 30

export const MOCK_MAX_CONTENT_BYTES = 1024 * 1024

type TMockWriteFailure = 403 | 500 | null

type TMockState = {
  isSessionActive: boolean
  logoutFailure: TMockWriteFailure
  writeFailure: TMockWriteFailure
  revisionConflictVersion: number | null
  nextPostId: number
  posts: TMockPostRecord[]
}

const state: TMockState = {
  isSessionActive: false,
  logoutFailure: null,
  writeFailure: null,
  revisionConflictVersion: null,
  nextPostId: 5,
  posts: seedMockPosts(),
}

export const resetMockDb = (): void => {
  state.isSessionActive = false
  state.logoutFailure = null
  state.writeFailure = null
  state.revisionConflictVersion = null
  state.nextPostId = 5
  state.posts = seedMockPosts()
}

export const isMockSessionActive = (): boolean => state.isSessionActive

export const setMockSession = (isActive: boolean): void => {
  state.isSessionActive = isActive
}

export const setMockLogoutFailure = (status: TMockWriteFailure): void => {
  state.logoutFailure = status
}

export const getMockLogoutFailure = (): TMockWriteFailure => state.logoutFailure

export const setMockWriteFailure = (status: TMockWriteFailure): void => {
  state.writeFailure = status
}

export const getMockWriteFailure = (): TMockWriteFailure => state.writeFailure

export const setMockRevisionConflict = (currentVersion: number | null): void => {
  state.revisionConflictVersion = currentVersion
}

export const getMockRevisionConflict = (): number | null => state.revisionConflictVersion

export const getMockMaxContentBytes = (): number => MOCK_MAX_CONTENT_BYTES

export const findMockPost = (
  id: number,
  { isDeletedIncluded = false }: { isDeletedIncluded?: boolean } = {},
): TMockPostRecord | null => {
  const record = state.posts.find((item) => item.post.id === id) ?? null

  if (!record) {
    return null
  }

  return isDeletedIncluded || !record.deleted ? record : null
}

export const listMockPosts = (): TMockPostRecord[] => state.posts

const uniqueSlug = (base: string, excludedId: number | null): string => {
  const taken = state.posts
    .filter((item) => item.post.id !== excludedId)
    .map((item) => item.post.slug)
  let candidate = base
  let suffix = 2

  while (taken.includes(candidate)) {
    candidate = `${base}-${suffix}`
    suffix += 1
  }

  return candidate
}

export const deriveMockSlug = (title: string, id: number, excludedId: number | null): string => {
  const base = slugify(title) || `post-${id}`

  return uniqueSlug(base, excludedId)
}

export const isMockSlugTaken = (slug: string, excludedId: number | null): boolean =>
  state.posts.some((item) => item.post.id !== excludedId && item.post.slug === slug)

export const insertMockPost = (record: TMockPostRecord): TMockPostRecord => {
  state.posts = [record, ...state.posts]
  state.nextPostId = Math.max(state.nextPostId, record.post.id + 1)

  return record
}

export const takeNextPostId = (): number => {
  const id = state.nextPostId
  state.nextPostId += 1

  return id
}

export const removeMockPost = (id: number): void => {
  state.posts = state.posts.filter((item) => item.post.id !== id)
}

export const toListItem = (record: TMockPostRecord): TPostListItem => ({
  id: record.post.id,
  title: record.post.title,
  slug: record.post.slug,
  status: record.post.status,
  published_at: record.post.published_at,
  created_at: record.post.created_at,
  updated_at: record.post.updated_at,
  excerpt: record.excerpt,
})

export const toRevisionListItem = (revision: TRevisionResponse): TRevisionListItem => ({
  id: revision.id,
  created_at: revision.created_at,
  kind: revision.kind,
  source: revision.source,
  title: revision.title,
  size: revision.size,
})

export const appendMockRevision = (
  record: TMockPostRecord,
  source: TRevisionSource,
  content: string,
  kind: TRevisionResponse['kind'] = 'revision',
): TRevisionResponse => {
  const revision: TRevisionResponse = {
    id: record.nextRevisionId,
    post_id: record.post.id,
    created_at: nowIso(),
    kind,
    source,
    title: record.post.title,
    size: byteLength(content),
    content,
  }

  record.nextRevisionId += 1
  record.revisions = [revision, ...record.revisions]

  return revision
}

export const touchMockPost = (record: TMockPostRecord, content: string): void => {
  record.post.content = content
  record.post.updated_at = nowIso()
  record.excerpt = stripToExcerpt(content)
}
