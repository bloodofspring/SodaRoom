import { useEffect, useRef } from 'react'

/**
 * Focuses the element once it appears. Deferred by a tick so a parent route
 * heading focus (or a closing dialog's focus return) cannot steal it.
 */
export const useFocusOnMount = <T extends HTMLElement>(isActive = true) => {
  const ref = useRef<T>(null)
  const hasFocusedRef = useRef(false)

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null

    if (!isActive) {
      hasFocusedRef.current = false
    } else if (!hasFocusedRef.current) {
      hasFocusedRef.current = true
      timeoutId = setTimeout(() => {
        ref.current?.focus()
      }, 0)
    }

    return () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId)
      }
    }
  }, [isActive])

  return ref
}
