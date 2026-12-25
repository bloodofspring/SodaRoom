/* eslint-disable no-param-reassign -- RTK reducers mutate Immer drafts by contract */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

import { type TPostResponse, type TPostStatus } from '@/types'

import { addPostsExtraReducers } from './Posts.extraReducers'
import { type TPostsRootState } from './Posts.thunks'
import { type TPostsEditorDraft, type TPostsState } from './types'

const createInitialState = (): TPostsState => ({
  list: {
    items: [],
    total: 0,
    limit: 20,
    offset: 0,
    status: null,
    isLoading: false,
    error: null,
    requestId: null,
  },
  entities: {},
  detail: { id: null, isLoading: false, isNotFound: false, error: null },
  editor: {
    mode: 'create',
    id: null,
    draft: { title: '', slug: '', status: 'draft', content: '' },
    version: null,
    isSlugTouched: false,
    isSaving: false,
    error: null,
    conflict: null,
    isNotFound: false,
  },
  revisions: {
    postId: null,
    items: [],
    total: 0,
    limit: 20,
    offset: 0,
    isLoading: false,
    error: null,
    selected: null,
    isSelectedLoading: false,
    selectedError: null,
    isRestoring: false,
    conflict: null,
    isNotFound: false,
  },
  pendingRestoreId: null,
  pendingRestoreTitle: null,
  lifecycle: { action: null, error: null },
})

export const postsSlice = createSlice({
  name: 'posts',
  initialState: createInitialState(),
  reducers: {
    resetPosts: () => createInitialState(),
    initEditor(state, action: PayloadAction<{ mode: 'create' | 'edit'; post?: TPostResponse }>) {
      const { mode, post } = action.payload

      state.editor = {
        mode,
        id: post?.id ?? null,
        draft: {
          title: post?.title ?? '',
          slug: post?.slug ?? '',
          status: post?.status ?? 'draft',
          content: post?.content ?? '',
        },
        version: post?.version ?? null,
        isSlugTouched: false,
        isSaving: false,
        error: null,
        conflict: null,
        isNotFound: false,
      }
    },
    setEditorDraft(state, action: PayloadAction<Partial<TPostsEditorDraft>>) {
      state.editor.draft = { ...state.editor.draft, ...action.payload }
    },
    setEditorSlugTouched(state, action: PayloadAction<boolean>) {
      state.editor.isSlugTouched = action.payload
    },
    clearEditorConflict(state) {
      state.editor.conflict = null
    },
    clearEditorError(state) {
      state.editor.error = null
    },
    clearRevisionsConflict(state) {
      state.revisions.conflict = null
    },
    resetRevisions(state) {
      state.revisions = createInitialState().revisions
    },
    clearLifecycleError(state) {
      state.lifecycle.error = null
    },
    dismissRestoreNotice(state) {
      state.pendingRestoreId = null
      state.pendingRestoreTitle = null
    },
  },
  extraReducers: addPostsExtraReducers,
})

export const {
  clearEditorConflict,
  clearEditorError,
  clearLifecycleError,
  clearRevisionsConflict,
  dismissRestoreNotice,
  initEditor,
  resetPosts,
  resetRevisions,
  setEditorDraft,
  setEditorSlugTouched,
} = postsSlice.actions

export const postsListSelector = (state: TPostsRootState) => state.posts.list
export const postsDetailSelector = (state: TPostsRootState) => state.posts.detail
export const postsEditorSelector = (state: TPostsRootState) => state.posts.editor
export const postsRevisionsSelector = (state: TPostsRootState) => state.posts.revisions
export const postsLifecycleSelector = (state: TPostsRootState) => state.posts.lifecycle
export const pendingRestoreIdSelector = (state: TPostsRootState) => state.posts.pendingRestoreId
export const pendingRestoreTitleSelector = (state: TPostsRootState) =>
  state.posts.pendingRestoreTitle
export const selectPostEntity = (state: TPostsRootState, id: number): TPostResponse | null =>
  state.posts.entities[id] ?? null
export const postsStatusFilterSelector = (state: TPostsRootState): TPostStatus | null =>
  state.posts.list.status

export { type TPostsConflict } from './types'
