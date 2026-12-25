'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { type ReactNode, useEffect } from 'react'

import { useAppDispatch, useAppSelector } from '@/store'
import {
  LOGIN_ROUTE,
  authActorSelector,
  authErrorSelector,
  authStatusSelector,
  recordReturnTo,
} from '@/store/slices/Auth'
import { LogoutControl } from '@/ui/components/LogoutControl'

import * as s from './styles'

export const BlogLayout = ({ children }: { children: ReactNode }) => {
  const pathname = usePathname()
  const router = useRouter()
  const dispatch = useAppDispatch()
  const status = useAppSelector(authStatusSelector)
  const actor = useAppSelector(authActorSelector)
  const error = useAppSelector(authErrorSelector)
  const isAuthenticated = status === 'authenticated'
  const isAdmin = actor?.role === 'admin'
  const isGuardedRoute =
    pathname === '/posts/new' || /^\/posts\/[1-9]\d*\/(edit|revisions)$/.test(pathname)

  useEffect(() => {
    if (isGuardedRoute || status !== 'unauthenticated' || !error.expiredNotice) {
      return
    }

    dispatch(recordReturnTo(pathname))
    router.replace(LOGIN_ROUTE)
  }, [isGuardedRoute, status, error.expiredNotice, pathname, dispatch, router])

  return (
    <s.Shell>
      <a className={s.skipLinkClass} href="#app-content">
        Перейти к содержимому
      </a>
      <s.Header>
        <Link
          aria-current={pathname === '/posts' ? 'page' : undefined}
          className={s.brandClass}
          href="/posts"
        >
          Архив
        </Link>
        {isAuthenticated && (
          <s.Nav aria-label="Разделы архива">
            {isAdmin && (
              <Link
                aria-current={pathname === '/posts/new' ? 'page' : undefined}
                className={s.navLinkClass}
                href="/posts/new"
              >
                Новая запись
              </Link>
            )}
            <LogoutControl />
          </s.Nav>
        )}
      </s.Header>
      <s.Main id="app-content" tabIndex={-1}>
        {children}
      </s.Main>
    </s.Shell>
  )
}
