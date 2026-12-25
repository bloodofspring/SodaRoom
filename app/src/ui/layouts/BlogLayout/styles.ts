import { css } from '@linaria/core'
import { styled } from '@linaria/react'

export const Shell = styled.div`
  display: flex;
  min-height: 100vh;
  flex-direction: column;
  background-color: var(--g-color-base-background);
  color: var(--g-color-text-primary);
`

export const Header = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--g-spacing-4) var(--g-spacing-6);
  border-bottom: 1px solid var(--g-color-line-generic);
`

export const Nav = styled.nav`
  display: flex;
  align-items: center;
  gap: var(--g-spacing-4);
`

export const Main = styled.main`
  width: 100%;
  max-width: 960px;
  flex: 1;
  padding: var(--g-spacing-6);
  margin: 0 auto;

  &:focus {
    outline: none;
  }
`

export const brandClass = css`
  font-size: var(--g-text-header-2-font-size);
  font-weight: 600;
`

export const navLinkClass = css`
  color: var(--g-color-text-primary);

  &:hover {
    text-decoration: underline;
  }

  &[aria-current='page'] {
    text-decoration: underline;
  }
`

export const skipLinkClass = css`
  position: absolute;
  z-index: 1000;
  top: -60px;
  left: var(--g-spacing-4);
  padding: var(--g-spacing-2) var(--g-spacing-3);
  border-radius: var(--g-border-radius-m);
  background-color: var(--g-color-base-background);
  color: var(--g-color-text-link);
  text-decoration: underline;

  &:focus {
    top: var(--g-spacing-2);
  }
`
