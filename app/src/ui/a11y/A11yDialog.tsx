import { Dialog, type DialogProps } from '@gravity-ui/uikit'
import { useEffect } from 'react'

import { MODAL_A11Y_PROPS } from './dialog'

/**
 * Gravity `Dialog` filters out `aria-modal` (only aria-label/labelledby/
 * describedby/details are forwarded), so mark the open dialog imperatively.
 * `VERIFY: uikit 8.0.0`; revisit when the kit exposes the prop.
 */
export const A11yDialog = ({ children, open, ...props }: DialogProps) => {
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null

    if (open) {
      timeoutId = setTimeout(() => {
        const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"]')
        const dialog = dialogs.item(dialogs.length - 1)

        dialog?.setAttribute('aria-modal', MODAL_A11Y_PROPS['aria-modal'])
      }, 0)
    }

    return () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId)
      }
    }
  }, [open])

  return (
    // eslint-disable-next-line react/jsx-props-no-spreading -- forwarding the Gravity Dialog contract
    <Dialog open={open} {...props}>
      {children}
    </Dialog>
  )
}
