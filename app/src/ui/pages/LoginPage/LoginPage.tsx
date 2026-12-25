'use client'

import { Button, Card, Loader, PasswordInput, Text, TextInput } from '@gravity-ui/uikit'
import { useRouter } from 'next/navigation'
import { type SyntheticEvent, useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'

import { useAppDispatch } from '@/store'
import {
  PROTECTED_LANDING_ROUTE,
  authErrorSelector,
  authReturnToSelector,
  authStatusSelector,
  authTransitionSelector,
  clearReturnTo,
  clearSignInError,
  consumeExpiredNotice,
  signIn,
} from '@/store/slices/Auth'

import { LoginNotice } from './components/LoginNotice'
import { LOGIN_FIELD_COPY, LOGIN_PAGE_COPY, lockedRetryHint } from './LoginPage.data'
import * as s from './styles'

type TFieldErrors = {
  identifier?: string
  password?: string
}

const MAX_FIELD_LENGTH = 200

export const LoginPage = () => {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const status = useSelector(authStatusSelector)
  const transition = useSelector(authTransitionSelector)
  const error = useSelector(authErrorSelector)
  const returnTo = useSelector(authReturnToSelector)

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<TFieldErrors>({})
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const [isExpiredNoticeVisible, setIsExpiredNoticeVisible] = useState(error.expiredNotice)

  const headingRef = useRef<HTMLHeadingElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const identifierRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const redirectedRef = useRef(false)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  useEffect(() => {
    if (status !== 'authenticated' || redirectedRef.current) {
      return
    }

    redirectedRef.current = true
    const target = returnTo ?? PROTECTED_LANDING_ROUTE

    dispatch(clearReturnTo())
    router.replace(target)
  }, [status, returnTo, dispatch, router])

  useEffect(() => {
    if (error.kind === 'invalid') {
      setPassword('')
    }
  }, [error.kind])

  useEffect(() => {
    if (!error.expiredNotice) {
      return
    }

    setIsExpiredNoticeVisible(true)
    dispatch(consumeExpiredNotice())
  }, [error.expiredNotice, dispatch])

  useEffect(() => {
    const isLockedWithWindow = error.kind === 'locked' && error.retryAfterSeconds !== null
    const intervalId = isLockedWithWindow
      ? setInterval(() => {
          setSecondsLeft((value) => (value === null || value <= 1 ? null : value - 1))
        }, 1000)
      : null

    setSecondsLeft(isLockedWithWindow ? error.retryAfterSeconds : null)

    return () => {
      if (intervalId !== null) {
        clearInterval(intervalId)
      }
    }
  }, [error.kind, error.retryAfterSeconds])

  useEffect(() => {
    if (error.kind) {
      errorRef.current?.focus()
    }
  }, [error.kind])

  if (status === 'authenticated') {
    return (
      <s.Redirecting aria-busy="true" data-testid="login-redirecting">
        <Loader size="l" />
        <Text color="complementary" variant="body-1">
          {LOGIN_PAGE_COPY.redirecting}
        </Text>
      </s.Redirecting>
    )
  }

  const isPending = transition === 'login'
  const isLocked = error.kind === 'locked'
  const isSubmitLocked = isLocked && (error.retryAfterSeconds === null || secondsLeft !== null)

  const handleUserEdit = () => {
    if (!error.kind) {
      return
    }

    dispatch(clearSignInError())
    setSecondsLeft(null)
  }

  const validate = (): TFieldErrors => {
    const nextErrors: TFieldErrors = {}

    if (identifier.trim() === '') {
      nextErrors.identifier = LOGIN_FIELD_COPY.identifierRequired
    } else if (identifier.length > MAX_FIELD_LENGTH) {
      nextErrors.identifier = LOGIN_FIELD_COPY.tooLong
    }

    if (password === '') {
      nextErrors.password = LOGIN_FIELD_COPY.passwordRequired
    } else if (password.length > MAX_FIELD_LENGTH) {
      nextErrors.password = LOGIN_FIELD_COPY.tooLong
    }

    return nextErrors
  }

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()

    const nextErrors = validate()

    setFieldErrors(nextErrors)

    if (nextErrors.identifier) {
      identifierRef.current?.focus()

      return
    }

    if (nextErrors.password) {
      passwordRef.current?.focus()

      return
    }

    if (transition === 'login') {
      return
    }

    dispatch(signIn({ identifier: identifier.trim(), password }))
  }

  return (
    <s.Page>
      <Card className={s.CardClass} view="outlined">
        <Text as="h1" className={s.TitleClass} ref={headingRef} tabIndex={-1} variant="header-2">
          {LOGIN_PAGE_COPY.heading}
        </Text>

        {isExpiredNoticeVisible && (
          <LoginNotice
            message={LOGIN_PAGE_COPY.noticeExpired}
            role="status"
            testId="login-notice-expired"
            theme="info"
          />
        )}

        {error.hydrationNotice && (
          <LoginNotice
            message={LOGIN_PAGE_COPY.noticeHydration}
            noticeRef={errorRef}
            testId="login-error-hydration"
            theme="warning"
          />
        )}

        {error.kind === 'invalid' && (
          <LoginNotice
            message={LOGIN_PAGE_COPY.errorInvalid}
            noticeRef={errorRef}
            testId="login-error-invalid"
            theme="danger"
          />
        )}

        {error.kind === 'network' && !error.hydrationNotice && (
          <LoginNotice
            message={LOGIN_PAGE_COPY.errorNetwork}
            noticeRef={errorRef}
            testId="login-error-network"
            theme="danger"
          />
        )}

        {error.kind === 'forbidden' && (
          <LoginNotice
            message={LOGIN_PAGE_COPY.errorForbidden}
            noticeRef={errorRef}
            testId="login-error-forbidden"
            theme="danger"
          />
        )}

        {isLocked && (
          <LoginNotice
            hint={secondsLeft === null ? undefined : lockedRetryHint(secondsLeft)}
            message={LOGIN_PAGE_COPY.errorLocked}
            noticeRef={errorRef}
            testId="login-error-locked"
            theme="warning"
          />
        )}

        <s.Form noValidate aria-busy={isPending} data-testid="login-form" onSubmit={handleSubmit}>
          <s.FieldWrapper>
            <TextInput
              autoComplete="username"
              controlProps={{ 'aria-required': true, required: true }}
              controlRef={identifierRef}
              errorMessage={fieldErrors.identifier}
              label={LOGIN_PAGE_COPY.identifierLabel}
              validationState={fieldErrors.identifier ? 'invalid' : undefined}
              value={identifier}
              onUpdate={(value) => {
                setIdentifier(value)
                handleUserEdit()
              }}
            />
          </s.FieldWrapper>

          <s.FieldWrapper>
            <PasswordInput
              autoComplete="current-password"
              controlProps={{ 'aria-required': true, required: true }}
              controlRef={passwordRef}
              errorMessage={fieldErrors.password}
              label={LOGIN_PAGE_COPY.passwordLabel}
              validationState={fieldErrors.password ? 'invalid' : undefined}
              value={password}
              onUpdate={(value) => {
                setPassword(value)
                handleUserEdit()
              }}
            />
          </s.FieldWrapper>

          <s.SubmitWrapper>
            <Button
              aria-busy={isPending}
              aria-disabled={isPending}
              data-testid="login-submit"
              disabled={isSubmitLocked}
              size="l"
              type="submit"
              view="action"
              width="max"
            >
              {isPending ? LOGIN_PAGE_COPY.submitting : LOGIN_PAGE_COPY.submit}
            </Button>
          </s.SubmitWrapper>

          <Text aria-live="polite" color="danger" variant="caption-2">
            {Object.keys(fieldErrors).length > 0 ? LOGIN_PAGE_COPY.validationAnnouncement : ' '}
          </Text>
        </s.Form>
      </Card>
    </s.Page>
  )
}
