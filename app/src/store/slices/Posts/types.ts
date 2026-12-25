import {
  type TPostListItem,
  type TPostResponse,
  type TPostStatus,
  type TRevisionListItem,
  type TRevisionResponse,
} from '@/types'

export type TPostsErrorKind =
  'network' | 'forbidden' | 'notFound' | 'invalid' | 'tooLarge' | 'notDeleted' | 'server'

export type TPostsError = {
  kind: TPostsErrorKind
  /**
  Server `{error}` literal for 400 messages; never raw response data.
  */
  message: string | null
}

export type TPostsConflict = {
  reason: 'version' | 'slug'
  currentVersion: number | null
}

export type TPostsListState = {
  items: TPostListItem[]
  total: number
  limit: number
  offset: number
  status: TPostStatus | null
  isLoading: boolean
  error: TPostsError | null
  requestId: string | null
}

export type TPostsDetailState = {
  id: number | null
  isLoading: boolean
  isNotFound: boolean
  error: TPostsError | null
}

export type TPostsEditorDraft = {
  title: string
  slug: string
  status: TPostStatus
  content: string
}

export type TPostsEditorState = {
  mode: 'create' | 'edit'
  id: number | null
  draft: TPostsEditorDraft
  version: number | null
  isSlugTouched: boolean
  isSaving: boolean
  error: TPostsError | null
  conflict: TPostsConflict | null
  isNotFound: boolean
}

export type TPostsRevisionsState = {
  postId: number | null
  items: TRevisionListItem[]
  total: number
  limit: number
  offset: number
  isLoading: boolean
  error: TPostsError | null
  selected: TRevisionResponse | null
  isSelectedLoading: boolean
  selectedError: TPostsError | null
  isRestoring: boolean
  conflict: { currentVersion: number | null } | null
  isNotFound: boolean
}

export type TPostsLifecycleState = {
  action: 'delete' | 'restore' | 'purge' | null
  error: TPostsError | null
}

export type TPostsState = {
  list: TPostsListState
  entities: Record<number, TPostResponse>
  detail: TPostsDetailState
  editor: TPostsEditorState
  revisions: TPostsRevisionsState
  pendingRestoreId: number | null
  pendingRestoreTitle: string | null
  lifecycle: TPostsLifecycleState
}
