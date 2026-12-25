import { css } from '@linaria/core'
import { styled } from '@linaria/react'

export const Page = styled.main`
  display: flex;
  min-height: 100vh;
  align-items: center;
  justify-content: center;
  padding: var(--g-spacing-6);
  background-color: var(--g-color-base-background);
  color: var(--g-color-text-primary);
`

export const CardClass = css`
  display: flex;
  width: 100%;
  max-width: 420px;
  flex-direction: column;
  padding: var(--g-spacing-8);
`

export const TitleClass = css`
  margin: 0 0 var(--g-spacing-6);

  &:focus {
    outline: none;
  }
`

export const Form = styled.form`
  display: flex;
  flex-direction: column;
`

export const FieldWrapper = styled.div`
  display: flex;
  flex-direction: column;
  margin-bottom: var(--g-spacing-5);
`

export const SubmitWrapper = styled.div`
  margin-top: var(--g-spacing-1);
`

export const Redirecting = styled.main`
  display: flex;
  min-height: 100vh;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background-color: var(--g-color-base-background);
  gap: var(--g-spacing-4);
`
