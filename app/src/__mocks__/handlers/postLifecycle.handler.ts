import { HttpResponse, http } from 'msw'

import { postPurgeEndpoint, postRestoreEndpoint } from '@/api'

import { findMockPost, removeMockPost } from '../fixtures/mockDb'
import { nowIso } from '../fixtures/records'

import { jsonError, parseId, requireSession, writeFailureResponse } from './posts.shared'

const handleRestorePost = http.post(postRestoreEndpoint(':id'), ({ params }) => {
  const unauthorized = requireSession()

  if (unauthorized) {
    return unauthorized
  }

  const failure = writeFailureResponse()

  if (failure) {
    return failure
  }

  const record = findMockPost(parseId(params.id) ?? 0, { isDeletedIncluded: true })

  if (!record) {
    return jsonError('post not found', 404)
  }

  if (!record.deleted) {
    return jsonError('post is not deleted', 409)
  }

  record.deleted = false
  record.post.deleted_at = null
  record.post.version += 1
  record.post.updated_at = nowIso()

  return HttpResponse.json(record.post, { status: 200 })
})

const handlePurgePost = http.delete(postPurgeEndpoint(':id'), ({ params }) => {
  const unauthorized = requireSession()

  if (unauthorized) {
    return unauthorized
  }

  const failure = writeFailureResponse()

  if (failure) {
    return failure
  }

  const record = findMockPost(parseId(params.id) ?? 0, { isDeletedIncluded: true })

  if (!record) {
    return jsonError('post not found', 404)
  }

  if (!record.deleted) {
    return jsonError('post is not deleted', 409)
  }

  removeMockPost(record.post.id)

  return new HttpResponse(null, { status: 204 })
})

export const postLifecycleHandlers = [handleRestorePost, handlePurgePost]
