import { styled } from '@linaria/react'
import Link from 'next/link'
import { type ReactNode } from 'react'

const StyledLink = styled(Link)`
  display: inline-flex;
  min-height: 28px;
  align-items: center;
  justify-content: center;
  padding: 0 var(--g-spacing-3);
  border: 1px solid var(--g-color-line-generic);
  border-radius: var(--g-border-radius-m);
  color: var(--g-color-text-primary);
  font-size: var(--g-text-body-2-font-size);
  text-decoration: none;

  &:hover {
    border-color: var(--g-color-line-generic-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--g-color-line-focus);
    outline-offset: 2px;
  }
`

type TLinkButtonProps = {
  href: string
  children: ReactNode
  testId?: string
}

/**
A real link styled like a small outlined button (client-side navigation).
*/
export const LinkButton = ({ children, href, testId }: TLinkButtonProps) => (
  <StyledLink data-testid={testId} href={href}>
    {children}
  </StyledLink>
)
