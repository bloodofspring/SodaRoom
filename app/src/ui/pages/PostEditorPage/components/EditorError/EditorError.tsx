import { type ReactNode } from 'react'

import { type TPostsError } from '@/store/slices/Posts'
import { LiveStatus } from '@/ui/components/LiveStatus'

import { POST_EDITOR_ERROR_MESSAGES } from '../../PostEditorPage.data'

type TEditorErrorProps = {
  error: TPostsError
  actions?: ReactNode
  testId?: string
}

export const EditorError = ({ actions, error, testId = 'editor-error' }: TEditorErrorProps) => (
  <LiveStatus
    actions={actions}
    message={
      error.kind === 'invalid' && error.message
        ? error.message
        : POST_EDITOR_ERROR_MESSAGES[error.kind]
    }
    testId={testId}
    theme={error.kind === 'tooLarge' ? 'warning' : 'danger'}
  />
)
