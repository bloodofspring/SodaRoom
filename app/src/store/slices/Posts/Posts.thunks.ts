import { createAsyncThunk, type ThunkDispatch, type UnknownAction } from '@reduxjs/toolkit'

import { PostsApiMethods } from '@/api'
import {
  type TCreatePostRequest,
  type TPostListResponse,
  type TPostResponse,
  type TPostStatus,
  type TRevisionListResponse,
  type TRevisionResponse,
  type TUpdatePostRequest,
} from '@/types'

import { type TPostsConflict, type TPostsError, type TPostsState } from './types'
import {
  classifyPostConflict,
  isNotFoundError,
  isPostNotDeletedError,
  mapPostsError,
} from './utils'

export type TPostsRootState = { posts: TPostsState }

type TThunkDispatch = ThunkDispatch<TPostsRootState, unknown, UnknownAction>

export type TPostEditorReject = {
  error: TPostsError | null
  conflict: TPostsConflict | null
  isNotFound: boolean
}

type TFetchPostsArgs = {
  limit: number
  offset: number
  status?: TPostStatus | null
}

type TRevisionsArgs = {
  postId: number
  limit: number
  offset: number
}

type TRevisionArgs = {
  postId: number
  revisionId: number
}

export type TDeletePostResult = {
  id: number
  isAlreadyDeleted: boolean
}

const toEditorReject = (error_: unknown): TPostEditorReject => {
  const conflict = classifyPostConflict(error_)

  if (conflict) {
    return { error: null, conflict, isNotFound: false }
  }

  const error = mapPostsError(error_)

  return { error, conflict: null, isNotFound: error.kind === 'notFound' }
}

export const fetchPosts = createAsyncThunk<
  TPostListResponse,
  TFetchPostsArgs,
  { state: TPostsRootState; rejectValue: TPostsError }
>('posts/fetchPosts', async (args, { rejectWithValue, signal }) => {
  try {
    return await PostsApiMethods.fetchPosts({ ...args, signal })
  } catch (error_) {
    return rejectWithValue(mapPostsError(error_))
  }
})

const refreshList = async (
  dispatch: TThunkDispatch,
  getState: () => TPostsRootState,
): Promise<void> => {
  const { limit, offset, status } = getState().posts.list

  await dispatch(fetchPosts({ limit, offset, status }))
}

export const fetchPost = createAsyncThunk<
  TPostResponse,
  number,
  { state: TPostsRootState; rejectValue: TPostsError }
>('posts/fetchPost', async (id, { rejectWithValue }) => {
  try {
    return await PostsApiMethods.fetchPost(id)
  } catch (error_) {
    return rejectWithValue(mapPostsError(error_))
  }
})

export const createPost = createAsyncThunk<
  TPostResponse,
  TCreatePostRequest,
  { state: TPostsRootState; rejectValue: TPostEditorReject }
>('posts/createPost', async (body, { dispatch, getState, rejectWithValue }) => {
  try {
    const post = await PostsApiMethods.createPost(body)

    await refreshList(dispatch, getState)

    return post
  } catch (error_) {
    return rejectWithValue(toEditorReject(error_))
  }
})

export const updatePost = createAsyncThunk<
  TPostResponse,
  { id: number; body: TUpdatePostRequest },
  { state: TPostsRootState; rejectValue: TPostEditorReject }
>('posts/updatePost', async ({ id, body }, { dispatch, getState, rejectWithValue }) => {
  try {
    const post = await PostsApiMethods.updatePost(id, body)

    await refreshList(dispatch, getState)

    return post
  } catch (error_) {
    return rejectWithValue(toEditorReject(error_))
  }
})

export const deletePost = createAsyncThunk<
  TDeletePostResult,
  number,
  { state: TPostsRootState; rejectValue: TPostsError }
>('posts/deletePost', async (id, { dispatch, getState, rejectWithValue }) => {
  let isAlreadyDeleted = false

  try {
    await PostsApiMethods.deletePost(id)
  } catch (error_) {
    // A second delete is a 404; the post is already gone, so treat it as done.
    if (!isNotFoundError(error_)) {
      return rejectWithValue(mapPostsError(error_))
    }

    isAlreadyDeleted = true
  }

  await refreshList(dispatch, getState)

  return { id, isAlreadyDeleted }
})

export const restorePost = createAsyncThunk<
  TPostResponse,
  number,
  { state: TPostsRootState; rejectValue: TPostsError }
>('posts/restorePost', async (id, { dispatch, getState, rejectWithValue }) => {
  try {
    const post = await PostsApiMethods.restorePost(id)

    await refreshList(dispatch, getState)

    return post
  } catch (error_) {
    // Restoring a live post is 409 `post is not deleted` — already the wanted state.
    if (isPostNotDeletedError(error_)) {
      try {
        const post = await PostsApiMethods.fetchPost(id)

        await refreshList(dispatch, getState)

        return post
      } catch (fetchError_) {
        return rejectWithValue(mapPostsError(fetchError_))
      }
    }

    return rejectWithValue(mapPostsError(error_))
  }
})

export const purgePost = createAsyncThunk<
  number,
  number,
  { state: TPostsRootState; rejectValue: TPostsError }
>('posts/purgePost', async (id, { dispatch, getState, rejectWithValue }) => {
  try {
    await PostsApiMethods.purgePost(id)
  } catch (error_) {
    if (!isNotFoundError(error_)) {
      return rejectWithValue(mapPostsError(error_))
    }
  }

  await refreshList(dispatch, getState)

  return id
})

export const fetchRevisions = createAsyncThunk<
  TRevisionListResponse,
  TRevisionsArgs,
  { state: TPostsRootState; rejectValue: TPostsError }
>('posts/fetchRevisions', async ({ postId, limit, offset }, { rejectWithValue }) => {
  try {
    return await PostsApiMethods.fetchRevisions(postId, { limit, offset })
  } catch (error_) {
    return rejectWithValue(mapPostsError(error_))
  }
})

const refreshRevisions = async (
  dispatch: TThunkDispatch,
  getState: () => TPostsRootState,
): Promise<void> => {
  const { postId, limit, offset } = getState().posts.revisions

  if (postId === null) {
    return
  }

  await dispatch(fetchRevisions({ postId, limit, offset }))
}

export const fetchRevision = createAsyncThunk<
  TRevisionResponse,
  TRevisionArgs,
  { state: TPostsRootState; rejectValue: TPostsError }
>('posts/fetchRevision', async ({ postId, revisionId }, { rejectWithValue }) => {
  try {
    return await PostsApiMethods.fetchRevision(postId, revisionId)
  } catch (error_) {
    return rejectWithValue(mapPostsError(error_))
  }
})

export const restoreRevision = createAsyncThunk<
  TPostResponse,
  TRevisionArgs,
  { state: TPostsRootState; rejectValue: TPostEditorReject }
>(
  'posts/restoreRevision',
  async ({ postId, revisionId }, { dispatch, getState, rejectWithValue }) => {
    try {
      const post = await PostsApiMethods.restoreRevision(postId, revisionId)

      await refreshRevisions(dispatch, getState)
      await refreshList(dispatch, getState)

      return post
    } catch (error_) {
      const conflict = classifyPostConflict(error_)

      if (conflict) {
        return rejectWithValue({ error: null, conflict, isNotFound: false })
      }

      const error = mapPostsError(error_)

      return rejectWithValue({
        error,
        conflict: null,
        isNotFound: error.kind === 'notFound',
      })
    }
  },
)
