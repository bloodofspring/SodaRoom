import { Button, Dialog, Text } from '@gravity-ui/uikit'
import { useState } from 'react'

import { type TPostsConflict } from '@/store/slices/Posts'
import { LiveStatus } from '@/ui/components/LiveStatus'
import { A11yDialog } from '@/ui/a11y/A11yDialog'

import { POST_EDITOR_COPY } from '../../PostEditorPage.data'

type TEditorConflictProps = {
  conflict: TPostsConflict
  onReload: () => void
  onOverwrite: () => void
}

export const EditorConflict = ({ conflict, onOverwrite, onReload }: TEditorConflictProps) => {
  const [isReloadOpen, setIsReloadOpen] = useState(false)

  if (conflict.reason === 'slug') {
    // The slug field owns focus; the alert still announces the conflict.
    return (
      <LiveStatus
        isFocusOnMount={false}
        message={POST_EDITOR_COPY.slugConflict}
        testId="editor-slug-conflict"
        theme="danger"
      />
    )
  }

  return (
    <>
      <LiveStatus
        actions={
          <>
            <Button
              data-testid="editor-conflict-reload"
              size="s"
              view="outlined"
              onClick={() => {
                setIsReloadOpen(true)
              }}
            >
              {POST_EDITOR_COPY.conflictReload}
            </Button>
            <Button
              aria-disabled={conflict.currentVersion === null}
              data-testid="editor-conflict-overwrite"
              size="s"
              view="action"
              onClick={onOverwrite}
            >
              {POST_EDITOR_COPY.conflictOverwrite}
            </Button>
          </>
        }
        message={
          conflict.currentVersion === null
            ? POST_EDITOR_COPY.conflictTitle
            : POST_EDITOR_COPY.conflictBody(conflict.currentVersion)
        }
        testId="editor-conflict"
        theme="warning"
        title={POST_EDITOR_COPY.conflictTitle}
      >
        {conflict.currentVersion === null && (
          <Text as="p" color="warning" variant="caption-2">
            {POST_EDITOR_COPY.conflictNoVersion}
          </Text>
        )}
      </LiveStatus>

      <A11yDialog
        aria-label={POST_EDITOR_COPY.conflictReloadTitle}
        open={isReloadOpen}
        onOpenChange={setIsReloadOpen}
      >
        <Dialog.Header caption={POST_EDITOR_COPY.conflictReloadTitle} />
        <Dialog.Body>{POST_EDITOR_COPY.conflictReloadBody}</Dialog.Body>
        <Dialog.Footer
          textButtonApply={POST_EDITOR_COPY.conflictReloadConfirm}
          textButtonCancel={POST_EDITOR_COPY.conflictCancel}
          onClickButtonApply={() => {
            setIsReloadOpen(false)
            onReload()
          }}
          onClickButtonCancel={() => {
            setIsReloadOpen(false)
          }}
        />
      </A11yDialog>
    </>
  )
}
