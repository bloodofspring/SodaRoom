'use client'

import { Button, Dialog, Loader, Text } from '@gravity-ui/uikit'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { formatArchiveDate } from '@/lib/format/date'
import { useAppDispatch, useAppSelector } from '@/store'
import { authStatusSelector } from '@/store/slices/Auth'
import {
  deletePost,
  fetchPost,
  postsDetailSelector,
  postsLifecycleSelector,
  selectPostEntity,
} from '@/store/slices/Posts'
import { A11yDialog } from '@/ui/a11y/A11yDialog'
import { BodyLink } from '@/ui/components/BodyLink'
import { LinkButton } from '@/ui/components/LinkButton'
import { LiveStatus } from '@/ui/components/LiveStatus'
import { VisuallyHidden } from '@/ui/components/VisuallyHidden'
import { PostContent } from '@/ui/components/PostContent'
import { PostStatusLabel } from '@/ui/components/PostStatusLabel'

import { POST_DETAIL_COPY } from './PostDetailPage.data'
import * as s from './styles'

const POST_ID_PATTERN = /^[1-9]\d*$/

export const PostDetailPage = () => {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const params = useParams<{ id: string }>()
  const rawId = typeof params.id === 'string' ? params.id : ''
  const isValidId = POST_ID_PATTERN.test(rawId)
  const postId = isValidId ? Number(rawId) : null

  const detail = useAppSelector(postsDetailSelector)
  const lifecycle = useAppSelector(postsLifecycleSelector)
  const status = useAppSelector(authStatusSelector)
  const post = useAppSelector((state) => (postId === null ? null : selectPostEntity(state, postId)))

  const headingRef = useRef<HTMLHeadingElement>(null)
  const loadingRef = useRef<HTMLDivElement>(null)
  const shouldFocusLoadingRef = useRef(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isDeleteError, setIsDeleteError] = useState(false)

  useEffect(() => {
    if (postId === null) {
      return
    }

    dispatch(fetchPost(postId))
  }, [dispatch, postId])

  useEffect(() => {
    headingRef.current?.focus()
  }, [post?.id, detail.isNotFound, isValidId])

  useEffect(() => {
    if (!(shouldFocusLoadingRef.current && detail.isLoading)) {
      return
    }

    shouldFocusLoadingRef.current = false
    loadingRef.current?.focus()
  }, [detail.isLoading])

  if (!isValidId) {
    return (
      <s.EmptyState>
        <Text as="h1" ref={headingRef} tabIndex={-1} variant="header-1">
          {POST_DETAIL_COPY.notFound}
        </Text>
        <BodyLink href="/posts">{POST_DETAIL_COPY.back}</BodyLink>
      </s.EmptyState>
    )
  }

  if (detail.isNotFound) {
    return (
      <s.EmptyState data-testid="post-not-found">
        <Text as="h1" ref={headingRef} tabIndex={-1} variant="header-1">
          {POST_DETAIL_COPY.notFound}
        </Text>
        <BodyLink href="/posts">{POST_DETAIL_COPY.back}</BodyLink>
      </s.EmptyState>
    )
  }

  if (detail.error !== null) {
    const isForbidden = detail.error.kind === 'forbidden'

    return (
      <s.EmptyState>
        <LiveStatus
          actions={
            isForbidden ? undefined : (
              <Button
                size="s"
                view="action"
                onClick={() => {
                  shouldFocusLoadingRef.current = true

                  if (postId !== null) {
                    dispatch(fetchPost(postId))
                  }
                }}
              >
                {POST_DETAIL_COPY.retry}
              </Button>
            )
          }
          message={isForbidden ? POST_DETAIL_COPY.forbidden : POST_DETAIL_COPY.error}
          testId="post-error"
          theme="danger"
        />
        <BodyLink href="/posts">{POST_DETAIL_COPY.back}</BodyLink>
      </s.EmptyState>
    )
  }

  if (!post) {
    return (
      <s.Loading
        aria-busy="true"
        aria-live="polite"
        data-testid="post-loading"
        ref={loadingRef}
        role="status"
        tabIndex={-1}
      >
        <Loader size="m" />
        <Text color="complementary">{POST_DETAIL_COPY.loading}</Text>
      </s.Loading>
    )
  }

  const handleDelete = async () => {
    if (postId === null || isDeleting) {
      return
    }

    setIsDeleting(true)
    setIsDeleteError(false)

    try {
      await dispatch(deletePost(postId)).unwrap()
      setIsDeleteOpen(false)
      router.push('/posts')
    } catch {
      setIsDeleteError(true)
    } finally {
      setIsDeleting(false)
    }
  }

  const isAuthenticated = status === 'authenticated'
  const archiveDate =
    formatArchiveDate(post.published_at ?? post.created_at) ?? POST_DETAIL_COPY.noDate
  const heading = post.title.trim() === '' ? archiveDate : post.title

  return (
    <s.Page data-testid="post-detail">
      <VisuallyHidden aria-live="polite" role="status">
        {POST_DETAIL_COPY.loaded}
      </VisuallyHidden>
      <s.Header>
        <s.MetaRow>
          <PostStatusLabel status={post.status} />
          {isAuthenticated && (
            <Text as="span" color="complementary" variant="caption-2">
              {POST_DETAIL_COPY.versionLabel(post.version)}
            </Text>
          )}
        </s.MetaRow>
        <Text as="h1" ref={headingRef} tabIndex={-1} variant="header-1">
          {heading}
        </Text>
        <s.MetaRow>
          <Text as="span" color="complementary" variant="caption-2">
            {post.published_at === null
              ? POST_DETAIL_COPY.notPublished
              : `${POST_DETAIL_COPY.archiveDate}: ${archiveDate}`}
          </Text>
          <Text as="span" color="complementary" variant="caption-2">
            {POST_DETAIL_COPY.slugLabel}: {post.slug}
          </Text>
        </s.MetaRow>
      </s.Header>

      {isAuthenticated && (
        <s.Actions>
          <LinkButton href={`/posts/${post.id}/edit`} testId="post-edit">
            {POST_DETAIL_COPY.edit}
          </LinkButton>
          <LinkButton href={`/posts/${post.id}/revisions`} testId="post-revisions">
            {POST_DETAIL_COPY.revisions}
          </LinkButton>
          <Button
            data-testid="post-delete"
            size="s"
            view="outlined"
            onClick={() => {
              setIsDeleteError(false)
              setIsDeleteOpen(true)
            }}
          >
            {POST_DETAIL_COPY.delete}
          </Button>
        </s.Actions>
      )}

      {post.content.trim() === '' ? (
        <Text as="p" color="complementary">
          {POST_DETAIL_COPY.emptyContent}
        </Text>
      ) : (
        <PostContent content={post.content} />
      )}

      <BodyLink href="/posts">{POST_DETAIL_COPY.back}</BodyLink>

      <A11yDialog
        aria-label={POST_DETAIL_COPY.deleteTitle}
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
      >
        <Dialog.Header caption={POST_DETAIL_COPY.deleteTitle} />
        <Dialog.Body>
          {POST_DETAIL_COPY.deleteBody}
          {isDeleteError && (
            <LiveStatus
              message={
                lifecycle.error?.kind === 'forbidden'
                  ? POST_DETAIL_COPY.forbidden
                  : POST_DETAIL_COPY.deleteError
              }
              testId="post-delete-error"
              theme="danger"
            />
          )}
        </Dialog.Body>
        <Dialog.Footer
          propsButtonApply={{
            'aria-busy': isDeleting,
            'aria-disabled': isDeleting,
            view: 'action',
          }}
          textButtonApply={POST_DETAIL_COPY.deleteConfirm}
          textButtonCancel={POST_DETAIL_COPY.cancel}
          onClickButtonApply={() => {
            handleDelete()
          }}
          onClickButtonCancel={() => {
            setIsDeleteOpen(false)
          }}
        />
      </A11yDialog>
    </s.Page>
  )
}
