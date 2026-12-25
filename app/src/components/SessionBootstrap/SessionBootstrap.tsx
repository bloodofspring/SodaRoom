'use client'

import { type ReactNode, useEffect, useRef } from 'react'

import { useAppDispatch } from '@/store'
import { hydrateSession } from '@/store/slices/Auth'

/**
 * One-shot client hydration after the MSW gate. The ref guards StrictMode
 * effect replays; the thunk itself short-circuits once the status is settled.
 */
export const SessionBootstrap = ({ children }: { children: ReactNode }) => {
  const dispatch = useAppDispatch()
  const isRequestedRef = useRef(false)

  useEffect(() => {
    if (isRequestedRef.current) {
      return
    }

    isRequestedRef.current = true
    dispatch(hydrateSession())
  }, [dispatch])

  return children
}
