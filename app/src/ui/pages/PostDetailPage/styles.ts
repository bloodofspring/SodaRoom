import { styled } from '@linaria/react'

export const Page = styled.div`
  display: flex;
  flex-direction: column;
  color-scheme: light;
  gap: var(--g-spacing-5);
`

export const Header = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--g-spacing-2);
`

export const MetaRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--g-spacing-3);
`

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--g-spacing-2);
`

export const Loading = styled.div`
  display: flex;
  min-height: 40vh;
  align-items: center;
  justify-content: center;
`

export const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--g-spacing-4);
`
