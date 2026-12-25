import { Dialog, Loader, Text } from '@gravity-ui/uikit'

import { type TPostsError } from '@/store/slices/Posts'
import { type TRevisionResponse } from '@/types'
import { A11yDialog } from '@/ui/a11y/A11yDialog'
import { LiveStatus } from '@/ui/components/LiveStatus'
import { PostContent } from '@/ui/components/PostContent'
import { VisuallyHidden } from '@/ui/components/VisuallyHidden'

import { REVISIONS_PAGE_COPY } from '../../RevisionsPage.data'
import * as s from '../../styles'

type TRevisionViewerProps = {
  isOpen: boolean
  isLoading: boolean
  error: TPostsError | null
  revision: TRevisionResponse | null
  onClose: () => void
}

export const RevisionViewer = ({
  error,
  isLoading,
  isOpen,
  onClose,
  revision,
}: TRevisionViewerProps) => (
  <A11yDialog
    aria-label={REVISIONS_PAGE_COPY.viewerTitle}
    open={isOpen}
    onOpenChange={(nextOpen) => !nextOpen && onClose()}
  >
    <Dialog.Header caption={REVISIONS_PAGE_COPY.viewerTitle} />
    <Dialog.Body>
      {isLoading && (
        <s.ViewerLoading aria-busy="true" role="status">
          <Loader size="m" />
          <VisuallyHidden>{REVISIONS_PAGE_COPY.viewerLoading}</VisuallyHidden>
        </s.ViewerLoading>
      )}
      {error !== null && (
        <LiveStatus
          message={
            error.kind === 'forbidden'
              ? REVISIONS_PAGE_COPY.forbidden
              : REVISIONS_PAGE_COPY.viewerError
          }
          testId="revision-viewer-error"
          theme="danger"
        />
      )}
      {!isLoading && error === null && revision !== null && (
        <s.ViewerBody>
          {revision.content === '' ? (
            <Text as="p" color="complementary">
              {REVISIONS_PAGE_COPY.viewerEmpty}
            </Text>
          ) : (
            <PostContent content={revision.content} />
          )}
        </s.ViewerBody>
      )}
    </Dialog.Body>
    <Dialog.Footer textButtonCancel={REVISIONS_PAGE_COPY.close} onClickButtonCancel={onClose} />
  </A11yDialog>
)
