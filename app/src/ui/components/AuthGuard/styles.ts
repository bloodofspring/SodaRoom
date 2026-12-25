import { styled } from '@linaria/react'

export const HydrationShell = styled.div`
  display: flex;
  min-height: 50vh;
  align-items: center;
  justify-content: center;
  background-color: var(--g-color-base-background);
`

export const VisuallyHidden = styled.span`
  position: absolute;
  overflow: hidden;
  width: 1px;
  height: 1px;
  padding: 0;
  border: 0;
  margin: -1px;
  clip-path: inset(50%);
  white-space: nowrap;
`

export const RedirectPlaceholder = styled.div`
  min-height: 1px;
`

export const AuthenticatedView = styled.div`
  display: contents;
`
