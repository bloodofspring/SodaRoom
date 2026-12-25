import { styled } from '@linaria/react'

export const Page = styled.div`
  display: flex;
  max-width: 760px;
  flex-direction: column;
  color-scheme: light;
  gap: var(--g-spacing-4);
`

export const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: var(--g-spacing-4);
`

export const FieldWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--g-spacing-2);
`

export const Counter = styled.div`
  display: flex;
  justify-content: flex-end;
`

export const Actions = styled.div`
  display: flex;
  align-items: center;
  gap: var(--g-spacing-3);
`

export const Loading = styled.div`
  display: flex;
  min-height: 40vh;
  align-items: center;
  justify-content: center;
`
