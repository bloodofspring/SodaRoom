import { Button, Dialog } from '@gravity-ui/uikit'
import { useState } from 'react'

import { A11yDialog } from '@/ui/a11y/A11yDialog'
import { LiveStatus } from '@/ui/components/LiveStatus'

import { POSTS_PAGE_COPY } from '../../PostsPage.data'

type TRestoreNoticeProps = {
  title: string | null
  isRestoring: boolean
  isPurging: boolean
  canPurge: boolean
  onRestore: () => void
  onPurge: () => void
}

export const RestoreNotice = ({
  canPurge,
  isPurging,
  isRestoring,
  onPurge,
  onRestore,
  title,
}: TRestoreNoticeProps) => {
  const [isPurgeOpen, setIsPurgeOpen] = useState(false)

  return (
    <>
      <LiveStatus
        actions={
          <>
            <Button
              aria-busy={isRestoring}
              aria-disabled={isRestoring}
              data-testid="restore-post"
              size="s"
              view="action"
              onClick={onRestore}
            >
              {isRestoring ? POSTS_PAGE_COPY.restoring : POSTS_PAGE_COPY.restore}
            </Button>
            {canPurge && (
              <Button
                data-testid="purge-post"
                size="s"
                view="outlined"
                onClick={() => {
                  setIsPurgeOpen(true)
                }}
              >
                {POSTS_PAGE_COPY.purge}
              </Button>
            )}
          </>
        }
        message={
          title ? `${POSTS_PAGE_COPY.deletedNotice} «${title}»` : POSTS_PAGE_COPY.deletedNotice
        }
        role="status"
        testId="restore-notice"
        theme="info"
      />

      <A11yDialog
        aria-label={POSTS_PAGE_COPY.purgeTitle}
        open={isPurgeOpen}
        onOpenChange={setIsPurgeOpen}
      >
        <Dialog.Header caption={POSTS_PAGE_COPY.purgeTitle} />
        <Dialog.Body>{POSTS_PAGE_COPY.purgeBody(title)}</Dialog.Body>
        <Dialog.Footer
          propsButtonApply={{
            'aria-busy': isPurging,
            'aria-disabled': isPurging,
            view: 'action',
          }}
          textButtonApply={POSTS_PAGE_COPY.purgeConfirm}
          textButtonCancel={POSTS_PAGE_COPY.cancel}
          onClickButtonApply={() => {
            if (isPurging) {
              return
            }

            setIsPurgeOpen(false)
            onPurge()
          }}
          onClickButtonCancel={() => {
            setIsPurgeOpen(false)
          }}
        />
      </A11yDialog>
    </>
  )
}
