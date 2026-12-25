import { styled } from '@linaria/react'

export const Page = styled.div`
  display: flex;
  flex-direction: column;
  color-scheme: light;
  gap: var(--g-spacing-5);
`

export const Header = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--g-spacing-4);
`

export const NoticeWrapper = styled.div`
  display: flex;
  flex-direction: column;
`

export const Results = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--g-spacing-4);
`

export const Loading = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--g-spacing-8) 0;
  gap: var(--g-spacing-3);
`

export const List = styled.ul`
  display: flex;
  flex-direction: column;
  padding: 0;
  margin: 0;
  gap: var(--g-spacing-4);
  list-style: none;
`

export const Row = styled.li`
  display: flex;
  flex-direction: column;
  padding: var(--g-spacing-4);
  border: 1px solid var(--g-color-line-generic);
  border-radius: var(--g-border-radius-l);
  gap: var(--g-spacing-2);
`

export const RowHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--g-spacing-3);
`

export const RowMeta = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--g-spacing-3);
`
