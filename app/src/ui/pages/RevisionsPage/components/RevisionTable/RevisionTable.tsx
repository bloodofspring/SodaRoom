import { Button } from '@gravity-ui/uikit'

import { formatArchiveDateTime, formatByteSize } from '@/lib/format/date'
import { type TRevisionListItem } from '@/types'

import {
  REVISION_KIND_LABELS,
  REVISION_SOURCE_LABELS,
  REVISIONS_PAGE_COPY,
} from '../../RevisionsPage.data'
import * as s from '../../styles'

type TRevisionTableProps = {
  items: TRevisionListItem[]
  onView: (item: TRevisionListItem) => void
  onRestore: (item: TRevisionListItem) => void
}

const getRevisionContext = (item: TRevisionListItem): string =>
  `${formatArchiveDateTime(item.created_at) ?? item.id}, ID ${item.id}`

export const RevisionTable = ({ items, onRestore, onView }: TRevisionTableProps) => (
  <s.Table>
    <thead>
      <tr>
        <s.TableHeadCell scope="col">ID</s.TableHeadCell>
        <s.TableHeadCell scope="col">Дата</s.TableHeadCell>
        <s.TableHeadCell scope="col">Тип</s.TableHeadCell>
        <s.TableHeadCell scope="col">Источник</s.TableHeadCell>
        <s.TableHeadCell scope="col">Заголовок</s.TableHeadCell>
        <s.TableHeadCell scope="col">Размер</s.TableHeadCell>
        <s.TableHeadCell scope="col">Действия</s.TableHeadCell>
      </tr>
    </thead>
    <tbody>
      {items.map((item) => (
        <tr key={item.id}>
          <s.TableCell>{item.id}</s.TableCell>
          <s.TableCell>{formatArchiveDateTime(item.created_at) ?? '—'}</s.TableCell>
          <s.TableCell>{REVISION_KIND_LABELS[item.kind]}</s.TableCell>
          <s.TableCell>{REVISION_SOURCE_LABELS[item.source]}</s.TableCell>
          <s.TableCell>
            {item.title.trim() === '' ? REVISIONS_PAGE_COPY.noTitle : item.title}
          </s.TableCell>
          <s.TableCell>
            {item.size === 0 ? REVISIONS_PAGE_COPY.emptySize : formatByteSize(item.size)}
          </s.TableCell>
          <s.TableCell>
            <s.RowActions>
              <Button
                aria-label={`${REVISIONS_PAGE_COPY.view}: ${getRevisionContext(item)}`}
                size="s"
                view="outlined"
                onClick={() => {
                  onView(item)
                }}
              >
                {REVISIONS_PAGE_COPY.view}
              </Button>
              <Button
                aria-label={`${REVISIONS_PAGE_COPY.restore}: ${getRevisionContext(item)}`}
                size="s"
                view="outlined"
                onClick={() => {
                  onRestore(item)
                }}
              >
                {REVISIONS_PAGE_COPY.restore}
              </Button>
            </s.RowActions>
          </s.TableCell>
        </tr>
      ))}
    </tbody>
  </s.Table>
)
