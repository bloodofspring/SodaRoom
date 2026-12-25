import { styled } from '@linaria/react'

export const Wrapper = styled.div`
  margin-bottom: var(--g-spacing-5);

  &:focus {
    outline: none;
  }
`

export const Hint = styled.p`
  margin: var(--g-spacing-2) 0 0;
  color: var(--g-color-text-complementary);
  font-size: var(--g-text-caption-2-font-size);
`
