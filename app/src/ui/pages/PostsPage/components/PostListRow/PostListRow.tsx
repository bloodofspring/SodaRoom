import { Text } from '@gravity-ui/uikit'

import { formatArchiveDate } from '@/lib/format/date'
import { type TPostStatus } from '@/types'
import { BodyLink } from '@/ui/components/BodyLink'
import { PostStatusLabel } from '@/ui/components/PostStatusLabel'

import { POSTS_PAGE_COPY } from '../../PostsPage.data'
import * as s from '../../styles'

type TPostListRowProps = {
  id: number
  title: string
  excerpt: string
  status: TPostStatus
  publishedAt: string | null
  createdAt: string
  canEdit: boolean
}

export const PostListRow = ({
  canEdit,
  createdAt,
  excerpt,
  id,
  publishedAt,
  status,
  title,
}: TPostListRowProps) => {
  const archiveDate = formatArchiveDate(publishedAt ?? createdAt) ?? POSTS_PAGE_COPY.noDate
  const heading = title.trim() === '' ? archiveDate : title

  return (
    <s.Row>
      <s.RowHeader>
        <Text as="h2" variant="header-2">
          <BodyLink href={`/posts/${id}`}>{heading}</BodyLink>
        </Text>
        <PostStatusLabel status={status} />
      </s.RowHeader>
      <Text as="p" color="complementary" variant="body-2">
        {excerpt}
      </Text>
      <s.RowMeta>
        <Text as="span" color="complementary" variant="caption-2">
          {publishedAt === null
            ? POSTS_PAGE_COPY.notPublished
            : `${POSTS_PAGE_COPY.archiveDate}: ${archiveDate}`}
        </Text>
        {canEdit && (
          <BodyLink
            ariaLabel={`${POSTS_PAGE_COPY.edit}: ${heading}, ID ${id}`}
            href={`/posts/${id}/edit`}
          >
            <Text as="span" color="info" variant="caption-2">
              {POSTS_PAGE_COPY.edit}
            </Text>
          </BodyLink>
        )}
      </s.RowMeta>
    </s.Row>
  )
}
