import { HttpResponse, http } from 'msw'

import { postRevisionEndpoint, postRevisionRestoreEndpoint, postRevisionsEndpoint } from '@/api'
import { type TRevisionListResponse } from '@/types'

import {
  appendMockRevision,
  findMockPost,
  getMockRevisionConflict,
  toRevisionListItem,
  touchMockPost,
} from '../fixtures/mockDb'

import {
  jsonError,
  parseId,
  parsePaging,
  requireSession,
  writeFailureResponse,
} from './posts.shared'

const handleGetRevisions = http.get(postRevisionsEndpoint(':id'), ({ params, request }) => {
  const unauthorized = requireSession()

  if (unauthorized) {
    return unauthorized
  }

  const paging = parsePaging(new URL(request.url))

  if ('error' in paging) {
    return jsonError(paging.error, 400)
  }

  const record = findMockPost(parseId(params.id) ?? 0)

  if (!record) {
    return jsonError('post not found', 404)
  }

  const items = record.revisions.map((revision) => toRevisionListItem(revision))
  const response: TRevisionListResponse = {
    items: items.slice(paging.offset, paging.offset + paging.limit),
    total: items.length,
    limit: paging.limit,
    offset: paging.offset,
  }

  return HttpResponse.json(response, { status: 200 })
})

const handleGetRevision = http.get(postRevisionEndpoint(':id', ':revisionId'), ({ params }) => {
  const unauthorized = requireSession()

  if (unauthorized) {
    return unauthorized
  }

  const record = findMockPost(parseId(params.id) ?? 0)

  if (!record) {
    return jsonError('post not found', 404)
  }

  const revisionId = parseId(params.revisionId)
  const revision = record.revisions.find((item) => item.id === revisionId)

  return revision
    ? HttpResponse.json(revision, { status: 200 })
    : jsonError('revision not found', 404)
})

const handleRestoreRevision = http.post(
  postRevisionRestoreEndpoint(':id', ':revisionId'),
  ({ params }) => {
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

    const conflictVersion = getMockRevisionConflict()

    if (conflictVersion !== null) {
      return jsonError('version conflict', 409, {
        'X-Current-Version': String(conflictVersion),
      })
    }

    const revisionId = parseId(params.revisionId)
    const revision = record.revisions.find((item) => item.id === revisionId)

    if (!revision) {
      return jsonError('revision not found', 404)
    }

    const currentContent = record.post.content

    record.post.version += 1
    appendMockRevision(record, 'restore-snapshot', currentContent)
    appendMockRevision(record, 'restore', revision.content, revision.kind)
    touchMockPost(record, revision.content)

    return HttpResponse.json(record.post, { status: 200 })
  },
)

export const revisionsHandlers = [handleGetRevisions, handleGetRevision, handleRestoreRevision]
