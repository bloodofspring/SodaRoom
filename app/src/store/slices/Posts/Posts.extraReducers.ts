/* eslint-disable no-param-reassign -- RTK reducers mutate Immer drafts by contract */
import { type ActionReducerMapBuilder } from '@reduxjs/toolkit'

import {
  createPost,
  deletePost,
  fetchPost,
  fetchPosts,
  fetchRevision,
  fetchRevisions,
  purgePost,
  restorePost,
  restoreRevision,
  updatePost,
} from './Posts.thunks'
import { type TPostsState } from './types'

const removeEntity = (state: TPostsState, id: number): void => {
  state.entities = Object.fromEntries(
    Object.entries(state.entities).filter(([key]) => Number(key) !== id),
  )
}

export const addPostsExtraReducers = (builder: ActionReducerMapBuilder<TPostsState>): void => {
  builder.addCase(fetchPosts.pending, (state, action) => {
    state.list.isLoading = true
    state.list.error = null
    state.list.limit = action.meta.arg.limit
    state.list.offset = action.meta.arg.offset
    state.list.status = action.meta.arg.status ?? null
    state.list.requestId = action.meta.requestId
  })
  builder.addCase(fetchPosts.fulfilled, (state, action) => {
    if (action.meta.requestId !== state.list.requestId) {
      return
    }

    state.list.items = action.payload.items
    state.list.total = action.payload.total
    state.list.limit = action.payload.limit
    state.list.offset = action.payload.offset
    state.list.isLoading = false
  })
  builder.addCase(fetchPosts.rejected, (state, action) => {
    if (action.meta.aborted || action.meta.requestId !== state.list.requestId) {
      return
    }

    state.list.isLoading = false
    state.list.error = action.payload ?? { kind: 'network', message: null }
  })
  builder.addCase(fetchPost.pending, (state, action) => {
    state.detail = { id: action.meta.arg, isLoading: true, isNotFound: false, error: null }
  })
  builder.addCase(fetchPost.fulfilled, (state, action) => {
    state.entities[action.payload.id] = action.payload
    state.detail = { id: action.payload.id, isLoading: false, isNotFound: false, error: null }
  })
  builder.addCase(fetchPost.rejected, (state, action) => {
    const error = action.payload ?? { kind: 'network', message: null }
    const { id } = state.detail

    state.detail.isLoading = false
    state.detail.error = error.kind === 'notFound' ? null : error
    state.detail.isNotFound = error.kind === 'notFound'

    if (id !== null && error.kind === 'notFound') {
      removeEntity(state, id)
    }
  })
  builder.addCase(createPost.pending, (state) => {
    state.editor.isSaving = true
    state.editor.error = null
    state.editor.conflict = null
    state.editor.isNotFound = false
  })
  builder.addCase(createPost.fulfilled, (state, action) => {
    state.entities[action.payload.id] = action.payload
    state.editor.id = action.payload.id
    state.editor.version = action.payload.version
    state.editor.draft = {
      title: action.payload.title,
      slug: action.payload.slug,
      status: action.payload.status,
      content: action.payload.content,
    }
    state.editor.isSaving = false
    state.editor.isSlugTouched = false
  })
  builder.addCase(createPost.rejected, (state, action) => {
    state.editor.isSaving = false
    state.editor.error = action.payload?.error ?? null
    state.editor.conflict = action.payload?.conflict ?? null
    state.editor.isNotFound = action.payload?.isNotFound ?? false
  })
  builder.addCase(updatePost.pending, (state) => {
    state.editor.isSaving = true
    state.editor.error = null
    state.editor.conflict = null
    state.editor.isNotFound = false
  })
  builder.addCase(updatePost.fulfilled, (state, action) => {
    state.entities[action.payload.id] = action.payload
    state.editor.id = action.payload.id
    // Adopt the incremented server version, otherwise the next save 409s.
    state.editor.version = action.payload.version
    state.editor.draft = {
      title: action.payload.title,
      slug: action.payload.slug,
      status: action.payload.status,
      content: action.payload.content,
    }
    state.editor.isSaving = false
    state.editor.isSlugTouched = false
  })
  builder.addCase(updatePost.rejected, (state, action) => {
    state.editor.isSaving = false
    state.editor.error = action.payload?.error ?? null
    state.editor.conflict = action.payload?.conflict ?? null
    state.editor.isNotFound = action.payload?.isNotFound ?? false
  })
  builder.addCase(deletePost.pending, (state) => {
    state.lifecycle = { action: 'delete', error: null }
  })
  builder.addCase(deletePost.fulfilled, (state, action) => {
    const { id, isAlreadyDeleted } = action.payload
    const title = state.entities[id]?.title ?? null

    state.list.items = state.list.items.filter((item) => item.id !== id)
    removeEntity(state, id)

    if (!isAlreadyDeleted) {
      state.pendingRestoreId = id
      state.pendingRestoreTitle = title
    }

    state.lifecycle = { action: null, error: null }
  })
  builder.addCase(deletePost.rejected, (state, action) => {
    state.lifecycle = {
      action: null,
      error: action.payload ?? { kind: 'network', message: null },
    }
  })
  builder.addCase(restorePost.pending, (state) => {
    state.lifecycle = { action: 'restore', error: null }
  })
  builder.addCase(restorePost.fulfilled, (state, action) => {
    state.entities[action.payload.id] = action.payload
    state.pendingRestoreId = null
    state.pendingRestoreTitle = null
    state.lifecycle = { action: null, error: null }
  })
  builder.addCase(restorePost.rejected, (state, action) => {
    state.lifecycle = {
      action: null,
      error: action.payload ?? { kind: 'network', message: null },
    }
  })
  builder.addCase(purgePost.pending, (state) => {
    state.lifecycle = { action: 'purge', error: null }
  })
  builder.addCase(purgePost.fulfilled, (state, action) => {
    const id = action.payload

    state.list.items = state.list.items.filter((item) => item.id !== id)
    removeEntity(state, id)
    const isRestoreNoticeForId = state.pendingRestoreId === id

    state.pendingRestoreId = isRestoreNoticeForId ? null : state.pendingRestoreId
    state.pendingRestoreTitle = isRestoreNoticeForId ? null : state.pendingRestoreTitle
    state.lifecycle = { action: null, error: null }
  })
  builder.addCase(purgePost.rejected, (state, action) => {
    if (action.payload?.kind === 'notDeleted') {
      state.pendingRestoreId = null
      state.pendingRestoreTitle = null
    }

    state.lifecycle = {
      action: null,
      error: action.payload ?? { kind: 'network', message: null },
    }
  })
  builder.addCase(fetchRevisions.pending, (state, action) => {
    state.revisions.isLoading = true
    state.revisions.error = null
    state.revisions.isNotFound = false
    state.revisions.postId = action.meta.arg.postId
    state.revisions.limit = action.meta.arg.limit
    state.revisions.offset = action.meta.arg.offset
  })
  builder.addCase(fetchRevisions.fulfilled, (state, action) => {
    state.revisions.items = action.payload.items
    state.revisions.total = action.payload.total
    state.revisions.limit = action.payload.limit
    state.revisions.offset = action.payload.offset
    state.revisions.isLoading = false
  })
  builder.addCase(fetchRevisions.rejected, (state, action) => {
    const error = action.payload ?? { kind: 'network', message: null }

    state.revisions.isLoading = false
    state.revisions.error = error.kind === 'notFound' ? null : error
    state.revisions.isNotFound = error.kind === 'notFound'
  })
  builder.addCase(fetchRevision.pending, (state) => {
    state.revisions.isSelectedLoading = true
    state.revisions.selected = null
    state.revisions.selectedError = null
  })
  builder.addCase(fetchRevision.fulfilled, (state, action) => {
    state.revisions.selected = action.payload
    state.revisions.isSelectedLoading = false
  })
  builder.addCase(fetchRevision.rejected, (state, action) => {
    state.revisions.isSelectedLoading = false
    state.revisions.selectedError = action.payload ?? { kind: 'network', message: null }
  })
  builder.addCase(restoreRevision.pending, (state) => {
    state.revisions.isRestoring = true
    state.revisions.error = null
    state.revisions.conflict = null
    state.revisions.isNotFound = false
  })
  builder.addCase(restoreRevision.fulfilled, (state, action) => {
    state.entities[action.payload.id] = action.payload
    state.revisions.isRestoring = false
    state.revisions.conflict = null
  })
  builder.addCase(restoreRevision.rejected, (state, action) => {
    state.revisions.isRestoring = false
    state.revisions.error = action.payload?.error ?? null
    state.revisions.conflict =
      action.payload?.conflict?.reason === 'version'
        ? { currentVersion: action.payload.conflict.currentVersion }
        : null
    state.revisions.isNotFound = action.payload?.isNotFound ?? false
  })
}
