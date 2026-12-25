import { styled } from '@linaria/react'

export const Page = styled.div`
  display: flex;
  flex-direction: column;
  color-scheme: light;
  gap: var(--g-spacing-4);
`

export const Header = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--g-spacing-4);
`

export const Results = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--g-spacing-4);
`

export const ViewerLoading = styled.div`
  display: flex;
  align-items: center;
  gap: var(--g-spacing-3);
`

export const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: var(--g-text-body-2-font-size);
`

export const TableHeadCell = styled.th`
  padding: var(--g-spacing-2) var(--g-spacing-3);
  border-bottom: 1px solid var(--g-color-line-generic);
  color: var(--g-color-text-complementary);
  font-weight: 500;
  text-align: left;
`

export const TableCell = styled.td`
  padding: var(--g-spacing-3);
  border-bottom: 1px solid var(--g-color-line-generic);
  vertical-align: middle;
`

export const RowActions = styled.div`
  display: flex;
  gap: var(--g-spacing-2);
`

export const Loading = styled.div`
  display: flex;
  min-height: 30vh;
  align-items: center;
  justify-content: center;
`

export const ViewerBody = styled.div`
  max-height: 60vh;
  overflow-y: auto;
`
