import { styled } from '@linaria/react'
import Link from 'next/link'
import { type ReactNode } from 'react'

const StyledLink = styled(Link)`
  color: var(--g-color-text-link);
  text-decoration: underline;
  text-underline-offset: 2px;

  &:hover {
    text-decoration-thickness: 2px;
  }

  &:focus-visible {
    outline: 2px solid var(--g-color-line-focus);
    outline-offset: 2px;
  }
`

type TBodyLinkProps = {
  href: string
  children: ReactNode
  ariaLabel?: string
}

/**
Visible inline link (colour + underline), not a hover-only affordance.
*/
export const BodyLink = ({ ariaLabel, children, href }: TBodyLinkProps) => (
  <StyledLink aria-label={ariaLabel} href={href}>
    {children}
  </StyledLink>
)
