'use client'

import { Button } from '@gravity-ui/uikit'
import { useRouter } from 'next/navigation'
import { useSelector } from 'react-redux'

import { useAppDispatch } from '@/store'
import {
  LOGIN_ROUTE,
  authStatusSelector,
  authTransitionSelector,
  signOut,
} from '@/store/slices/Auth'

/**
Visible only for a live session; always lands on `/login`, even on failure.
*/
export const LogoutControl = () => {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const status = useSelector(authStatusSelector)
  const transition = useSelector(authTransitionSelector)

  if (status !== 'authenticated') {
    return null
  }

  const isPending = transition === 'logout'

  const handleLogout = async () => {
    if (isPending) {
      return
    }

    await dispatch(signOut())
    router.replace(LOGIN_ROUTE)
  }

  return (
    <Button
      aria-busy={isPending}
      aria-disabled={isPending}
      data-testid="logout-control"
      size="s"
      view="outlined"
      onClick={() => {
        handleLogout()
      }}
    >
      {isPending ? 'Выхожу…' : 'Выйти'}
    </Button>
  )
}
