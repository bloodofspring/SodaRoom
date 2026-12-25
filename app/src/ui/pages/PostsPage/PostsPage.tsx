'use client'

import { Button, Loader, Pagination, Select, Text } from '@gravity-ui/uikit'
import { useEffect, useRef, useState } from 'react'

import { useAppDispatch, useAppSelector } from '@/store'
import { authActorSelector, authStatusSelector } from '@/store/slices/Auth'
import {
  fetchPosts,
  pendingRestoreIdSelector,
  pendingRestoreTitleSelector,
  postsLifecycleSelector,
  postsListSelector,
  purgePost,
  restorePost,
} from '@/store/slices/Posts'
import { type TPostStatus } from '@/types'
import { LiveStatus } from '@/ui/components/LiveStatus'
import { VisuallyHidden } from '@/ui/components/VisuallyHidden'

import { PostListRow } from './components/PostListRow'
import { RestoreNotice } from './components/RestoreNotice'
import { POSTS_PAGE_COPY, POSTS_PAGE_LIMIT, STATUS_FILTER_OPTIONS } from './PostsPage.data'
import * as s from './styles'

type TStatusFilter = TPostStatus | 'all'

export const PostsPage = () => {
  const dispatch = useAppDispatch()
  const list = useAppSelector(postsListSelector)
  const status = useAppSelector(authStatusSelector)
  const actor = useAppSelector(authActorSelector)
  const lifecycle = useAppSelector(postsLifecycleSelector)
  const pendingRestoreId = useAppSelector(pendingRestoreIdSelector)
  const pendingRestoreTitle = useAppSelector(pendingRestoreTitleSelector)

  const [offset, setOffset] = useState(0)
  const [filter, setFilter] = useState<TStatusFilter>('all')
  const previousStatusRef = useRef(status)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const resultsStatusRef = useRef<HTMLSpanElement>(null)

  const isAuthenticated = status === 'authenticated'
  const isAdmin = actor?.role === 'admin'
  const isRestoring = lifecycle.action === 'restore'
  const isPurging = lifecycle.action === 'purge'
  const isListForbidden = list.error?.kind === 'forbidden'
  const isLifecycleForbidden = lifecycle.error?.kind === 'forbidden'

  const focusResults = () => {
    resultsStatusRef.current?.focus()
  }

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  useEffect(() => {
    if (previousStatusRef.current === status) {
      return
    }

    previousStatusRef.current = status
    setFilter('all')
    setOffset(0)
  }, [status])

  useEffect(() => {
    const requestedStatus = isAuthenticated && filter !== 'all' ? filter : null

    const request = dispatch(
      fetchPosts({ limit: POSTS_PAGE_LIMIT, offset, status: requestedStatus }),
    )

    return () => {
      request.abort()
    }
  }, [dispatch, offset, filter, isAuthenticated])

  useEffect(() => {
    if (!(offset > 0 && (list.total === 0 || offset >= list.total))) {
      return
    }

    const lastPageOffset = (Math.ceil(list.total / POSTS_PAGE_LIMIT) - 1) * POSTS_PAGE_LIMIT

    setOffset(Math.max(0, lastPageOffset))
  }, [list.total, offset])

  const handleRetry = () => {
    focusResults()
    dispatch(
      fetchPosts({
        limit: POSTS_PAGE_LIMIT,
        offset,
        status: isAuthenticated && filter !== 'all' ? filter : null,
      }),
    )
  }

  const handleRestore = async () => {
    if (pendingRestoreId === null || isRestoring) {
      return
    }

    try {
      await dispatch(restorePost(pendingRestoreId)).unwrap()
    } catch {
      // The lifecycle error is announced by its own live region.
    }

    focusResults()
  }

  const handlePurge = async () => {
    if (pendingRestoreId === null || isPurging) {
      return
    }

    try {
      await dispatch(purgePost(pendingRestoreId)).unwrap()
    } catch {
      // The lifecycle error is announced by its own live region.
    }

    focusResults()
  }

  const page = Math.floor(offset / POSTS_PAGE_LIMIT) + 1
  const isEmpty = !list.isLoading && list.error === null && list.items.length === 0
  const emptyMessage = filter === 'all' ? POSTS_PAGE_COPY.empty : POSTS_PAGE_COPY.emptyFiltered
  const resultsMessage =
    [
      { isActive: list.isLoading, message: POSTS_PAGE_COPY.loading },
      { isActive: list.error !== null, message: POSTS_PAGE_COPY.error },
      { isActive: list.items.length === 0, message: emptyMessage },
      { isActive: true, message: POSTS_PAGE_COPY.resultCount(list.total) },
    ].find((state) => state.isActive)?.message ?? emptyMessage
  let lifecycleMessage: string = POSTS_PAGE_COPY.lifecycleError

  if (isLifecycleForbidden) {
    lifecycleMessage = POSTS_PAGE_COPY.forbidden
  } else if (lifecycle.error?.kind === 'notDeleted') {
    lifecycleMessage = POSTS_PAGE_COPY.alreadyLive
  }

  return (
    <s.Page>
      <s.Header>
        <Text as="h1" ref={headingRef} tabIndex={-1} variant="header-1">
          {POSTS_PAGE_COPY.heading}
        </Text>
        {isAuthenticated && (
          <Select
            data-testid="posts-status-filter"
            label={POSTS_PAGE_COPY.filterLabel}
            options={STATUS_FILTER_OPTIONS}
            value={[filter]}
            width="auto"
            onUpdate={(values) => {
              const nextValue = values[0] ?? 'all'

              setFilter(nextValue as TStatusFilter)
              setOffset(0)
              focusResults()
            }}
          />
        )}
      </s.Header>

      {pendingRestoreId !== null && (
        <s.NoticeWrapper>
          <RestoreNotice
            canPurge={isAdmin}
            isPurging={isPurging}
            isRestoring={isRestoring}
            title={pendingRestoreTitle}
            onPurge={() => {
              handlePurge()
            }}
            onRestore={() => {
              handleRestore()
            }}
          />
        </s.NoticeWrapper>
      )}

      {lifecycle.error !== null && (
        <LiveStatus message={lifecycleMessage} testId="posts-lifecycle-error" theme="warning" />
      )}

      {list.error !== null && (
        <LiveStatus
          actions={
            isListForbidden ? undefined : (
              <Button size="s" view="action" onClick={handleRetry}>
                {POSTS_PAGE_COPY.retry}
              </Button>
            )
          }
          message={isListForbidden ? POSTS_PAGE_COPY.forbidden : POSTS_PAGE_COPY.error}
          testId="posts-error"
          theme="danger"
        />
      )}

      <s.Results aria-busy={list.isLoading} data-testid="posts-results">
        <VisuallyHidden
          aria-live="polite"
          data-testid="posts-results-status"
          ref={resultsStatusRef}
          role="status"
          tabIndex={-1}
        >
          {resultsMessage}
        </VisuallyHidden>

        {list.isLoading && (
          <s.Loading data-testid="posts-loading">
            <Loader size="m" />
            <Text color="complementary">{POSTS_PAGE_COPY.loading}</Text>
          </s.Loading>
        )}

        {isEmpty && (
          <Text as="p" color="complementary" qa="posts-empty">
            {emptyMessage}
          </Text>
        )}

        {!list.isLoading && list.items.length > 0 && (
          <s.List>
            {list.items.map((item) => (
              <PostListRow
                canEdit={isAuthenticated && isAdmin}
                createdAt={item.created_at}
                excerpt={item.excerpt}
                id={item.id}
                key={item.id}
                publishedAt={item.published_at}
                status={item.status}
                title={item.title}
              />
            ))}
          </s.List>
        )}

        {list.total > POSTS_PAGE_LIMIT && (
          <Pagination
            page={page}
            pageSize={POSTS_PAGE_LIMIT}
            total={list.total}
            onUpdate={(nextPage) => {
              setOffset((nextPage - 1) * POSTS_PAGE_LIMIT)
              focusResults()
            }}
          />
        )}
      </s.Results>
    </s.Page>
  )
}
