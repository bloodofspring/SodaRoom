'use client'

import { Loader } from '@gravity-ui/uikit'
import { usePathname, useRouter } from 'next/navigation'
import { type ReactNode, useEffect } from 'react'
import { useSelector } from 'react-redux'

import { useAppDispatch } from '@/store'
import { LOGIN_ROUTE, authStatusSelector, recordReturnTo } from '@/store/slices/Auth'

import * as s from './styles'

/**
 * UX-only route guard (the server stays authoritative): a neutral shell while
 * the session is unknown, a redirect with the internal return path when
 * anonymous, and children only for an authenticated actor.
 */
export const AuthGuard = ({ children }: { children: ReactNode }) => {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const pathname = usePathname()
  const status = useSelector(authStatusSelector)

  useEffect(() => {
    if (status !== 'unauthenticated') {
      return
    }

    dispatch(recordReturnTo(pathname))
    router.replace(LOGIN_ROUTE)
  }, [status, dispatch, router, pathname])

  if (status === 'unknown') {
    return (
      <s.HydrationShell aria-busy="true" data-testid="auth-hydration">
        <Loader size="m" />
        <s.VisuallyHidden>Проверка сессии</s.VisuallyHidden>
      </s.HydrationShell>
    )
  }

  return status === 'authenticated' ? (
    <s.AuthenticatedView>{children}</s.AuthenticatedView>
  ) : (
    <s.RedirectPlaceholder data-testid="auth-redirecting" />
  )
}
