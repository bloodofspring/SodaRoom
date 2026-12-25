import { styled } from '@linaria/react'

export const Content = styled.div`
  color: var(--g-color-text-primary);
  font-size: var(--g-text-body-1-font-size);
  line-height: 1.65;

  h2,
  h3,
  h4 {
    margin: var(--g-spacing-5) 0 var(--g-spacing-3);
    line-height: 1.3;
  }

  p,
  ul,
  ol,
  blockquote,
  pre {
    margin: 0 0 var(--g-spacing-4);
  }

  ul,
  ol {
    padding-left: var(--g-spacing-6);
  }

  blockquote {
    padding-left: var(--g-spacing-4);
    border-left: 3px solid var(--g-color-line-generic);
    color: var(--g-color-text-complementary);
  }

  pre {
    padding: var(--g-spacing-3);
    border-radius: var(--g-border-radius-m);
    background-color: var(--g-color-base-generic);
    overflow-x: auto;
  }

  code {
    font-family: var(--g-font-family-monospace, monospace);
  }

  a {
    color: var(--g-color-text-link);
    text-decoration: underline;
  }

  img {
    max-width: 100%;
    height: auto;
  }

  hr {
    border: 0;
    border-top: 1px solid var(--g-color-line-generic);
    margin: var(--g-spacing-5) 0;
  }
`
