export const POSTS_ENDPOINT = '/api/v1/posts'

export const postEndpoint = (id: number | string): string => `/api/v1/posts/${id}`

export const postRestoreEndpoint = (id: number | string): string => `/api/v1/posts/${id}/restore`

export const postPurgeEndpoint = (id: number | string): string => `/api/v1/posts/${id}/purge`

export const postRevisionsEndpoint = (id: number | string): string =>
  `/api/v1/posts/${id}/revisions`

export const postRevisionEndpoint = (id: number | string, revisionId: number | string): string =>
  `/api/v1/posts/${id}/revisions/${revisionId}`

export const postRevisionRestoreEndpoint = (
  id: number | string,
  revisionId: number | string,
): string => `/api/v1/posts/${id}/revisions/${revisionId}/restore`
