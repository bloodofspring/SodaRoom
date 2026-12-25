'use client'

import { Button, Dialog, Loader, Pagination, Text } from '@gravity-ui/uikit'
import { useParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { useAppDispatch, useAppSelector } from '@/store'
import {
  fetchPost,
  fetchRevision,
  fetchRevisions,
  postsRevisionsSelector,
  resetRevisions,
  restoreRevision,
  selectPostEntity,
} from '@/store/slices/Posts'
import { type TRevisionListItem } from '@/types'
import { A11yDialog } from '@/ui/a11y/A11yDialog'
import { BodyLink } from '@/ui/components/BodyLink'
import { LinkButton } from '@/ui/components/LinkButton'
import { LiveStatus } from '@/ui/components/LiveStatus'
import { VisuallyHidden } from '@/ui/components/VisuallyHidden'

import { RevisionTable } from './components/RevisionTable'
import { RevisionViewer } from './components/RevisionViewer'
import { REVISIONS_PAGE_COPY } from './RevisionsPage.data'
import * as s from './styles'

const POST_ID_PATTERN = /^[1-9]\d*$/
const REVISIONS_PAGE_LIMIT = 20

export const RevisionsPage = () => {
  const dispatch = useAppDispatch()
  const params = useParams<{ id: string }>()
  const rawId = typeof params.id === 'string' ? params.id : ''
  const isValidId = POST_ID_PATTERN.test(rawId)
  const postId = isValidId ? Number(rawId) : null

  const revisions = useAppSelector(postsRevisionsSelector)
  const post = useAppSelector((state) => (postId === null ? null : selectPostEntity(state, postId)))

  const headingRef = useRef<HTMLHeadingElement>(null)
  const resultsStatusRef = useRef<HTMLSpanElement>(null)
  const [offset, setOffset] = useState(0)
  const [viewingRevision, setViewingRevision] = useState<TRevisionListItem | null>(null)
  const [restoringRevision, setRestoringRevision] = useState<TRevisionListItem | null>(null)
  const [isRestored, setIsRestored] = useState(false)

  useEffect(() => {
    if (postId === null) {
      return
    }

    dispatch(fetchPost(postId))
    dispatch(fetchRevisions({ postId, limit: REVISIONS_PAGE_LIMIT, offset }))
  }, [dispatch, postId, offset])

  useEffect(() => {
    headingRef.current?.focus()
  }, [isValidId, revisions.isNotFound])

  const focusResults = () => {
    resultsStatusRef.current?.focus()
  }

  useEffect(
    () => () => {
      dispatch(resetRevisions())
    },
    [dispatch],
  )

  useEffect(() => {
    if (postId === null || revisions.conflict === null) {
      return
    }

    dispatch(fetchRevisions({ postId, limit: REVISIONS_PAGE_LIMIT, offset }))
  }, [dispatch, postId, offset, revisions.conflict])

  if (!isValidId || revisions.isNotFound) {
    return (
      <s.Page>
        <Text as="h1" ref={headingRef} tabIndex={-1} variant="header-1">
          {REVISIONS_PAGE_COPY.notFound}
        </Text>
        <BodyLink href="/posts">{REVISIONS_PAGE_COPY.backToList}</BodyLink>
      </s.Page>
    )
  }

  const openViewer = (revision: TRevisionListItem) => {
    if (postId === null) {
      return
    }

    setViewingRevision(revision)
    dispatch(fetchRevision({ postId, revisionId: revision.id }))
  }

  const handleRestore = async () => {
    if (postId === null || restoringRevision === null || revisions.isRestoring) {
      return
    }

    const revisionId = restoringRevision.id

    setIsRestored(false)

    try {
      await dispatch(restoreRevision({ postId, revisionId })).unwrap()
      setRestoringRevision(null)
      setIsRestored(true)
    } catch {
      setRestoringRevision(null)
    }
  }

  const heading = post && post.title.trim() !== '' ? post.title : REVISIONS_PAGE_COPY.heading
  const page = Math.floor(offset / REVISIONS_PAGE_LIMIT) + 1
  const isEmpty = !revisions.isLoading && revisions.error === null && revisions.items.length === 0
  const isRevisionsForbidden = revisions.error?.kind === 'forbidden'
  const resultsMessage =
    [
      { isActive: revisions.isLoading, message: REVISIONS_PAGE_COPY.loading },
      { isActive: revisions.error !== null, message: REVISIONS_PAGE_COPY.error },
      { isActive: revisions.items.length === 0, message: REVISIONS_PAGE_COPY.empty },
      { isActive: true, message: REVISIONS_PAGE_COPY.resultCount(revisions.total) },
    ].find((state) => state.isActive)?.message ?? REVISIONS_PAGE_COPY.empty

  return (
    <s.Page>
      <s.Header>
        <div>
          <Text as="h1" ref={headingRef} tabIndex={-1} variant="header-1">
            {REVISIONS_PAGE_COPY.heading}
          </Text>
          <Text as="p" color="complementary">
            {heading}
          </Text>
        </div>
        <LinkButton href={`/posts/${postId ?? ''}`}>{REVISIONS_PAGE_COPY.backToPost}</LinkButton>
      </s.Header>

      {isRestored && (
        <LiveStatus
          message={REVISIONS_PAGE_COPY.restored}
          role="status"
          testId="revisions-restored"
          theme="success"
        />
      )}

      {revisions.conflict !== null && (
        <LiveStatus
          actions={
            <Button
              size="s"
              view="action"
              onClick={() => {
                if (postId === null) {
                  return
                }

                focusResults()
                dispatch(fetchRevisions({ postId, limit: REVISIONS_PAGE_LIMIT, offset }))
              }}
            >
              {REVISIONS_PAGE_COPY.conflictRefresh}
            </Button>
          }
          message={REVISIONS_PAGE_COPY.conflictBody(revisions.conflict.currentVersion)}
          testId="revisions-conflict"
          theme="warning"
          title={REVISIONS_PAGE_COPY.conflictTitle}
        />
      )}

      {revisions.error !== null && (
        <LiveStatus
          actions={
            isRevisionsForbidden ? undefined : (
              <Button
                size="s"
                view="action"
                onClick={() => {
                  if (postId === null) {
                    return
                  }

                  focusResults()
                  dispatch(fetchRevisions({ postId, limit: REVISIONS_PAGE_LIMIT, offset }))
                }}
              >
                {REVISIONS_PAGE_COPY.retry}
              </Button>
            )
          }
          message={isRevisionsForbidden ? REVISIONS_PAGE_COPY.forbidden : REVISIONS_PAGE_COPY.error}
          testId="revisions-error"
          theme="danger"
        />
      )}

      <s.Results aria-busy={revisions.isLoading} data-testid="revisions-results">
        <VisuallyHidden
          aria-live="polite"
          data-testid="revisions-results-status"
          ref={resultsStatusRef}
          role="status"
          tabIndex={-1}
        >
          {resultsMessage}
        </VisuallyHidden>

        {revisions.isLoading && (
          <s.Loading>
            <Loader size="m" />
            <Text color="complementary">{REVISIONS_PAGE_COPY.loading}</Text>
          </s.Loading>
        )}

        {isEmpty && (
          <Text as="p" color="complementary" qa="revisions-empty">
            {REVISIONS_PAGE_COPY.empty}
          </Text>
        )}

        {revisions.items.length > 0 && (
          <RevisionTable
            items={revisions.items}
            onRestore={(item) => {
              setRestoringRevision(item)
            }}
            onView={(item) => {
              openViewer(item)
            }}
          />
        )}

        {revisions.total > REVISIONS_PAGE_LIMIT && (
          <Pagination
            page={page}
            pageSize={REVISIONS_PAGE_LIMIT}
            total={revisions.total}
            onUpdate={(nextPage) => {
              setOffset((nextPage - 1) * REVISIONS_PAGE_LIMIT)
              focusResults()
            }}
          />
        )}
      </s.Results>

      <RevisionViewer
        error={revisions.selectedError}
        isLoading={revisions.isSelectedLoading}
        isOpen={viewingRevision !== null}
        revision={revisions.selected}
        onClose={() => {
          setViewingRevision(null)
        }}
      />

      <A11yDialog
        aria-label={REVISIONS_PAGE_COPY.restoreTitle}
        open={restoringRevision !== null}
        onOpenChange={(open) => !open && setRestoringRevision(null)}
      >
        <Dialog.Header caption={REVISIONS_PAGE_COPY.restoreTitle} />
        <Dialog.Body>{REVISIONS_PAGE_COPY.restoreBody}</Dialog.Body>
        <Dialog.Footer
          propsButtonApply={{
            'aria-busy': revisions.isRestoring,
            'aria-disabled': revisions.isRestoring,
            view: 'action',
          }}
          textButtonApply={REVISIONS_PAGE_COPY.restoreConfirm}
          textButtonCancel={REVISIONS_PAGE_COPY.cancel}
          onClickButtonApply={() => {
            handleRestore()
          }}
          onClickButtonCancel={() => {
            setRestoringRevision(null)
          }}
        />
      </A11yDialog>
    </s.Page>
  )
}
