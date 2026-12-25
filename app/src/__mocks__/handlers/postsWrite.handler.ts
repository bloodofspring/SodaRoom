import { HttpResponse, http } from 'msw'

import { POSTS_ENDPOINT, postEndpoint } from '@/api'
import { type TCreatePostRequest, type TPostResponse, type TUpdatePostRequest } from '@/types'

import {
  appendMockRevision,
  deriveMockSlug,
  findMockPost,
  insertMockPost,
  isMockSlugTaken,
  takeNextPostId,
  touchMockPost,
} from '../fixtures/mockDb'
import { nowIso } from '../fixtures/records'

import {
  isPostStatus,
  jsonError,
  parseId,
  requireSession,
  tooLargeResponse,
  writeFailureResponse,
} from './posts.shared'

const handleCreatePost = http.post(POSTS_ENDPOINT, async ({ request }) => {
  const unauthorized = requireSession()

  if (unauthorized) {
    return unauthorized
  }

  const failure = writeFailureResponse()

  if (failure) {
    return failure
  }

  const body = (await request.json()) as Partial<TCreatePostRequest>
  const content = typeof body.content === 'string' ? body.content : ''

  if (content.trim() === '') {
    return jsonError('content: must not be empty', 400)
  }

  if (body.status !== undefined && !isPostStatus(body.status)) {
    return jsonError('status: must be published, draft, or private', 400)
  }

  const tooLarge = tooLargeResponse(content)

  if (tooLarge) {
    return tooLarge
  }

  if (
    typeof body.slug === 'string' &&
    body.slug.trim() !== '' &&
    isMockSlugTaken(body.slug, null)
  ) {
    return jsonError('slug already exists', 409)
  }

  const id = takeNextPostId()
  const title = typeof body.title === 'string' ? body.title : ''
  const status = isPostStatus(body.status) ? body.status : 'draft'
  const slug =
    typeof body.slug === 'string' && body.slug.trim() !== ''
      ? body.slug
      : deriveMockSlug(title, id, null)
  const timestamp = nowIso()
  const post: TPostResponse = {
    id,
    title,
    content,
    slug,
    status,
    version: 1,
    published_at: status === 'published' ? timestamp : null,
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null,
  }
  const record = insertMockPost({
    post,
    excerpt: '',
    revisions: [],
    nextRevisionId: 1,
    deleted: false,
  })

  touchMockPost(record, content)
  appendMockRevision(record, 'edit', content)

  return HttpResponse.json(record.post, {
    status: 201,
    headers: { Location: postEndpoint(id) },
  })
})

const handleUpdatePost = http.put(postEndpoint(':id'), async ({ params, request }) => {
  const unauthorized = requireSession()

  if (unauthorized) {
    return unauthorized
  }

  const failure = writeFailureResponse()

  if (failure) {
    return failure
  }

  const record = findMockPost(parseId(params.id) ?? 0)

  if (!record) {
    return jsonError('post not found', 404)
  }

  const body = (await request.json()) as Partial<TUpdatePostRequest>

  if (
    typeof body.title !== 'string' ||
    typeof body.content !== 'string' ||
    !isPostStatus(body.status) ||
    typeof body.version !== 'number' ||
    !Number.isSafeInteger(body.version) ||
    body.version < 1
  ) {
    return jsonError('invalid request body', 400)
  }

  const tooLarge = tooLargeResponse(body.content)

  if (tooLarge) {
    return tooLarge
  }

  if (body.version !== record.post.version) {
    return jsonError('version conflict', 409, {
      'X-Current-Version': String(record.post.version),
    })
  }

  const nextSlug = typeof body.slug === 'string' && body.slug.trim() !== '' ? body.slug : null

  if (nextSlug !== null && isMockSlugTaken(nextSlug, record.post.id)) {
    return jsonError('slug already exists', 409)
  }

  const isContentChanged = body.content !== record.post.content
  const wasPublished = record.post.status === 'published'

  record.post.title = body.title
  record.post.status = body.status
  record.post.version += 1

  if (nextSlug !== null) {
    record.post.slug = nextSlug
  }

  if (!wasPublished && body.status === 'published' && record.post.published_at === null) {
    record.post.published_at = nowIso()
  }

  touchMockPost(record, body.content)

  if (isContentChanged) {
    appendMockRevision(record, 'edit', body.content)
  }

  return HttpResponse.json(record.post, { status: 200 })
})

const handleDeletePost = http.delete(postEndpoint(':id'), ({ params }) => {
  const unauthorized = requireSession()

  if (unauthorized) {
    return unauthorized
  }

  const failure = writeFailureResponse()

  if (failure) {
    return failure
  }

  const record = findMockPost(parseId(params.id) ?? 0)

  if (!record) {
    return jsonError('post not found', 404)
  }

  record.deleted = true
  record.post.deleted_at = nowIso()

  return new HttpResponse(null, { status: 204 })
})

export const postsWriteHandlers = [handleCreatePost, handleUpdatePost, handleDeletePost]
