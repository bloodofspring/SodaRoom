import { BlogApiClient } from '@/api/clients/BlogApiClient'
import {
  type TCreatePostRequest,
  type TPostListResponse,
  type TPostResponse,
  type TPostStatus,
  type TRevisionListResponse,
  type TRevisionResponse,
  type TUpdatePostRequest,
} from '@/types'

import {
  POSTS_ENDPOINT,
  postEndpoint,
  postPurgeEndpoint,
  postRestoreEndpoint,
  postRevisionEndpoint,
  postRevisionRestoreEndpoint,
  postRevisionsEndpoint,
} from './Posts.endpoints'

export type TFetchPostsParams = {
  limit: number
  offset: number
  status?: TPostStatus | null
  signal?: AbortSignal
}

export type TFetchRevisionsParams = {
  limit: number
  offset: number
  signal?: AbortSignal
}

/**
Raw `GET /posts` envelope; `status` is omitted for anonymous reads.
*/
const fetchPosts = async ({
  limit,
  offset,
  status,
  signal,
}: TFetchPostsParams): Promise<TPostListResponse> => {
  const response = await BlogApiClient.get<TPostListResponse>(POSTS_ENDPOINT, {
    params: { limit, offset, status: status ?? undefined },
    signal,
  })

  return response.data
}

const fetchPost = async (id: number, signal?: AbortSignal): Promise<TPostResponse> => {
  const response = await BlogApiClient.get<TPostResponse>(postEndpoint(id), { signal })

  return response.data
}

const createPost = async (body: TCreatePostRequest): Promise<TPostResponse> => {
  const response = await BlogApiClient.post<TPostResponse>(POSTS_ENDPOINT, body)

  return response.data
}

const updatePost = async (id: number, body: TUpdatePostRequest): Promise<TPostResponse> => {
  const response = await BlogApiClient.put<TPostResponse>(postEndpoint(id), body)

  return response.data
}

const deletePost = async (id: number): Promise<void> => {
  await BlogApiClient.delete(postEndpoint(id))
}

const restorePost = async (id: number): Promise<TPostResponse> => {
  const response = await BlogApiClient.post<TPostResponse>(postRestoreEndpoint(id))

  return response.data
}

const purgePost = async (id: number): Promise<void> => {
  await BlogApiClient.delete(postPurgeEndpoint(id))
}

const fetchRevisions = async (
  id: number,
  { limit, offset, signal }: TFetchRevisionsParams,
): Promise<TRevisionListResponse> => {
  const response = await BlogApiClient.get<TRevisionListResponse>(postRevisionsEndpoint(id), {
    params: { limit, offset },
    signal,
  })

  return response.data
}

const fetchRevision = async (id: number, revisionId: number): Promise<TRevisionResponse> => {
  const response = await BlogApiClient.get<TRevisionResponse>(postRevisionEndpoint(id, revisionId))

  return response.data
}

const restoreRevision = async (id: number, revisionId: number): Promise<TPostResponse> => {
  const response = await BlogApiClient.post<TPostResponse>(
    postRevisionRestoreEndpoint(id, revisionId),
  )

  return response.data
}

export const PostsApiMethods = {
  fetchPosts,
  fetchPost,
  createPost,
  updatePost,
  deletePost,
  restorePost,
  purgePost,
  fetchRevisions,
  fetchRevision,
  restoreRevision,
}
