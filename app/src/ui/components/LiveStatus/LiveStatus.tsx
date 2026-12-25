'use client'

import { Alert } from '@gravity-ui/uikit'
import { type ReactNode } from 'react'

import { useFocusOnMount } from '@/ui/hooks/useFocusOnMount'

import * as s from './styles'

type TLiveStatusProps = {
  /**
  `alert` for errors/conflicts, `status` for saved/restored/deleted notices.
  */
  role?: 'alert' | 'status'
  theme?: 'danger' | 'warning' | 'info' | 'success' | 'normal' | 'clear' | 'utility'
  message: ReactNode
  title?: ReactNode
  actions?: ReactNode
  testId?: string
  /**
  Slug-field conflicts announce without stealing focus from the field.
  */
  isFocusOnMount?: boolean
  children?: ReactNode
}

/**
 * The single live region for non-login feedback. Gravity `Alert` has no role,
 * so the wrapper owns `role`/`aria-live`/focus and every page reuses it.
 */
export const LiveStatus = ({
  actions,
  children,
  isFocusOnMount = true,
  message,
  role = 'alert',
  testId,
  theme = 'danger',
  title,
}: TLiveStatusProps) => {
  const ref = useFocusOnMount<HTMLDivElement>(isFocusOnMount)

  return (
    <s.Wrapper
      aria-atomic="true"
      aria-live={role === 'alert' ? 'assertive' : 'polite'}
      data-testid={testId}
      ref={ref}
      role={role}
      tabIndex={-1}
    >
      <Alert actions={actions} message={message} theme={theme} title={title} view="filled" />
      {children}
    </s.Wrapper>
  )
}
