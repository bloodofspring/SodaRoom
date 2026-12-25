import { HttpResponse, http } from 'msw'

import { POSTS_ENDPOINT, postEndpoint } from '@/api'

import { isMockSessionActive, listMockPosts, toListItem } from '../fixtures/mockDb'

import {
  findVisibleRecord,
  isPostStatus,
  jsonError,
  parseId,
  parsePaging,
  toListResponse,
} from './posts.shared'

const handleGetPosts = http.get(POSTS_ENDPOINT, ({ request }) => {
  const url = new URL(request.url)
  const paging = parsePaging(url)

  if ('error' in paging) {
    return jsonError(paging.error, 400)
  }

  const statusRaw = url.searchParams.get('status')

  if (statusRaw !== null && !isPostStatus(statusRaw)) {
    return jsonError('status: must be published, draft, or private', 400)
  }

  // An anonymous caller sees published posts only; a requested draft/private
  // filter is ignored, exactly as the backend does.
  const isAuthenticated = isMockSessionActive()
  const requestedStatus = isAuthenticated && statusRaw !== null ? statusRaw : null

  const items = listMockPosts()
    .filter((record) => !record.deleted)
    .filter((record) => isAuthenticated || record.post.status === 'published')
    .filter((record) => requestedStatus === null || record.post.status === requestedStatus)
    .map((record) => toListItem(record))
    .toSorted((left, right) => right.id - left.id)

  return HttpResponse.json(toListResponse(items, paging.limit, paging.offset), { status: 200 })
})

const handleGetPost = http.get(postEndpoint(':id'), ({ params }) => {
  const record = findVisibleRecord(parseId(params.id))

  return record ? HttpResponse.json(record.post, { status: 200 }) : jsonError('post not found', 404)
})

export const postsHandlers = [handleGetPosts, handleGetPost]
