import { Alert } from '@gravity-ui/uikit'
import { type Ref } from 'react'

import * as s from './styles'

type TLoginNoticeProps = {
  message: string
  hint?: string
  theme: 'danger' | 'info' | 'warning'
  testId: string
  role?: 'alert' | 'status'
  noticeRef?: Ref<HTMLDivElement>
}

export const LoginNotice = ({
  hint,
  message,
  noticeRef,
  role = 'alert',
  testId,
  theme,
}: TLoginNoticeProps) => (
  <s.Wrapper data-testid={testId} ref={noticeRef} role={role} tabIndex={noticeRef ? -1 : undefined}>
    <Alert message={message} theme={theme} view="filled" />
    {hint && <s.Hint data-testid={`${testId}-hint`}>{hint}</s.Hint>}
  </s.Wrapper>
)
