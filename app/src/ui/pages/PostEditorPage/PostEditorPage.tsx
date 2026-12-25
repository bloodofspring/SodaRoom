/* eslint-disable max-lines -- the editor page orchestrates form, load and conflict states */
'use client'

import { Button, Loader, Text } from '@gravity-ui/uikit'
import { useParams, useRouter } from 'next/navigation'
import { type SyntheticEvent, useEffect, useMemo, useRef, useState } from 'react'

import { useAppDispatch, useAppSelector } from '@/store'
import { LinkButton } from '@/ui/components/LinkButton'
import { LiveStatus } from '@/ui/components/LiveStatus'
import {
  type TPostsEditorDraft,
  clearEditorConflict,
  clearEditorError,
  createPost,
  fetchPost,
  initEditor,
  postsDetailSelector,
  postsEditorSelector,
  selectPostEntity,
  setEditorDraft,
  setEditorSlugTouched,
  updatePost,
} from '@/store/slices/Posts'
import { type TCreatePostRequest, type TUpdatePostRequest } from '@/types'

import { EditorConflict } from './components/EditorConflict'
import { EditorError } from './components/EditorError'
import { EditorForm } from './components/EditorForm'
import { EMPTY_DRAFT, POST_ID_PATTERN, toDraft } from './PostEditorPage.utils'
import {
  POST_EDITOR_COPY,
  POST_EDITOR_MAX_CONTENT_BYTES,
  POST_EDITOR_MAX_TITLE_LENGTH,
} from './PostEditorPage.data'
import * as s from './styles'

export const PostEditorPage = ({ mode }: { mode: 'create' | 'edit' }) => {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const params = useParams<{ id?: string }>()
  const editor = useAppSelector(postsEditorSelector)
  const detail = useAppSelector(postsDetailSelector)

  const rawId = typeof params.id === 'string' ? params.id : ''
  const isValidId = POST_ID_PATTERN.test(rawId)
  const postId = mode === 'edit' && isValidId ? Number(rawId) : null
  const post = useAppSelector((state) => (postId === null ? null : selectPostEntity(state, postId)))

  const headingRef = useRef<HTMLHeadingElement>(null)
  const loadingRef = useRef<HTMLDivElement>(null)
  const shouldFocusLoadingRef = useRef(false)
  const contentRef = useRef<HTMLTextAreaElement>(null)
  const slugRef = useRef<HTMLInputElement>(null)
  const loadedRef = useRef<string | number | null>(null)
  const initialDraftRef = useRef<TPostsEditorDraft | null>(null)

  const [contentError, setContentError] = useState<string | null>(null)
  const [isSaved, setIsSaved] = useState(false)

  useEffect(() => {
    headingRef.current?.focus()
  }, [mode, post?.id, detail.isNotFound, isValidId])

  useEffect(() => {
    if (editor.conflict?.reason === 'slug') {
      slugRef.current?.focus()
    }
  }, [editor.conflict])

  useEffect(() => {
    if (postId !== null) {
      dispatch(fetchPost(postId))
    }
  }, [dispatch, postId])

  useEffect(() => {
    if (!(shouldFocusLoadingRef.current && detail.isLoading)) {
      return
    }

    shouldFocusLoadingRef.current = false
    loadingRef.current?.focus()
  }, [detail.isLoading])

  const retryLoad = () => {
    if (postId === null) {
      return
    }

    shouldFocusLoadingRef.current = true
    dispatch(fetchPost(postId))
  }

  useEffect(() => {
    if (mode !== 'create' || loadedRef.current === 'create') {
      return
    }

    dispatch(initEditor({ mode: 'create' }))
    loadedRef.current = 'create'
    initialDraftRef.current = EMPTY_DRAFT
  }, [mode, dispatch])

  useEffect(() => {
    if (mode !== 'edit' || postId === null || !post || loadedRef.current === postId) {
      return
    }

    dispatch(initEditor({ mode: 'edit', post }))
    loadedRef.current = postId
    initialDraftRef.current = toDraft(post)
    setIsSaved(false)
    setContentError(null)
  }, [mode, postId, post, dispatch])

  const contentBytes = useMemo(
    () => new TextEncoder().encode(editor.draft.content).length,
    [editor.draft.content],
  )
  const isOverLimit = contentBytes > POST_EDITOR_MAX_CONTENT_BYTES

  const initialDraft = initialDraftRef.current
  const isDirty =
    initialDraft !== null &&
    (editor.draft.title !== initialDraft.title ||
      editor.draft.slug !== initialDraft.slug ||
      editor.draft.status !== initialDraft.status ||
      editor.draft.content !== initialDraft.content)

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }

    if (isDirty) {
      window.addEventListener('beforeunload', handleBeforeUnload)
    }

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [isDirty])

  if (mode === 'edit' && (!isValidId || detail.isNotFound || editor.isNotFound)) {
    return (
      <s.Page>
        <Text as="h1" ref={headingRef} tabIndex={-1} variant="header-1">
          {POST_EDITOR_COPY.notFound}
        </Text>
        <LinkButton href="/posts">{POST_EDITOR_COPY.cancel}</LinkButton>
      </s.Page>
    )
  }

  if (mode === 'edit' && detail.error !== null) {
    return (
      <s.Page>
        <EditorError
          actions={
            <Button size="s" view="action" onClick={retryLoad}>
              {POST_EDITOR_COPY.retry}
            </Button>
          }
          error={detail.error}
          testId="editor-load-error"
        />
        <LinkButton href="/posts">{POST_EDITOR_COPY.cancel}</LinkButton>
      </s.Page>
    )
  }

  if (mode === 'edit' && !post) {
    return (
      <s.Loading aria-busy="true" aria-live="polite" ref={loadingRef} role="status" tabIndex={-1}>
        <Loader size="m" />
        <Text color="complementary">{POST_EDITOR_COPY.loading}</Text>
      </s.Loading>
    )
  }

  const handleDraftChange = (patch: Partial<TPostsEditorDraft>) => {
    dispatch(setEditorDraft(patch))
    dispatch(clearEditorError())
    setIsSaved(false)
    setContentError(null)

    if (patch.slug !== undefined && editor.conflict?.reason === 'slug') {
      dispatch(clearEditorConflict())
    }
  }

  const buildSlugField = (): { slug?: string } => {
    const slug = editor.draft.slug.trim()
    const initialSlug = initialDraft?.slug ?? ''
    const shouldSendSlug = slug !== '' && (mode === 'create' || slug !== initialSlug)

    return shouldSendSlug ? { slug } : {}
  }

  const saveUpdate = async (version: number) => {
    if (postId === null) {
      return
    }

    const payload: TUpdatePostRequest = {
      title: editor.draft.title,
      content: editor.draft.content,
      status: editor.draft.status,
      version,
      ...buildSlugField(),
    }

    try {
      const saved = await dispatch(updatePost({ id: postId, body: payload })).unwrap()

      initialDraftRef.current = toDraft(saved)
      setIsSaved(true)
    } catch {
      // The slice carries the mapped error or conflict state.
    }
  }

  const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (editor.isSaving) {
      return
    }

    if (mode === 'create') {
      if (editor.draft.content.trim() === '') {
        setContentError(POST_EDITOR_COPY.contentRequired)
        contentRef.current?.focus()

        return
      }

      const payload: TCreatePostRequest = {
        title: editor.draft.title,
        content: editor.draft.content,
        status: editor.draft.status,
        ...buildSlugField(),
      }

      try {
        const created = await dispatch(createPost(payload)).unwrap()

        router.replace(`/posts/${created.id}`)
      } catch {
        // The slice carries the mapped error or conflict state.
      }

      return
    }

    if (editor.version !== null) {
      await saveUpdate(editor.version)
    }
  }

  const handleReloadLatest = () => {
    if (postId === null) {
      return
    }

    loadedRef.current = null
    dispatch(fetchPost(postId))
  }

  const handleOverwrite = () => {
    if (
      editor.isSaving ||
      editor.conflict?.reason !== 'version' ||
      editor.conflict.currentVersion === null
    ) {
      return
    }

    saveUpdate(editor.conflict.currentVersion)
  }

  const heading = mode === 'create' ? POST_EDITOR_COPY.createHeading : POST_EDITOR_COPY.editHeading
  const isTitleTooLong = editor.draft.title.length > POST_EDITOR_MAX_TITLE_LENGTH

  return (
    <s.Page>
      <Text as="h1" ref={headingRef} tabIndex={-1} variant="header-1">
        {heading}
      </Text>

      {editor.error !== null && <EditorError error={editor.error} />}
      {editor.conflict !== null && (
        <EditorConflict
          conflict={editor.conflict}
          onOverwrite={handleOverwrite}
          onReload={handleReloadLatest}
        />
      )}
      {contentError !== null && (
        <LiveStatus
          isFocusOnMount={false}
          message={contentError}
          testId="editor-content-error"
          theme="danger"
        />
      )}
      {isSaved && (
        <LiveStatus
          message={POST_EDITOR_COPY.saved}
          role="status"
          testId="editor-saved"
          theme="success"
        />
      )}

      <EditorForm
        contentBytes={contentBytes}
        contentError={contentError}
        contentRef={contentRef}
        draft={editor.draft}
        isContentRequired={mode === 'create'}
        isCreate={mode === 'create'}
        isOverLimit={isOverLimit}
        isSaving={editor.isSaving}
        isTitleTooLong={isTitleTooLong}
        slugError={editor.conflict?.reason === 'slug' ? POST_EDITOR_COPY.slugFieldError : null}
        slugRef={slugRef}
        onDraftChange={handleDraftChange}
        onSlugTouched={() => {
          dispatch(setEditorSlugTouched(true))
        }}
        onSubmit={handleSubmit}
      />
    </s.Page>
  )
}
