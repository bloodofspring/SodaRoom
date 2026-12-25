import { Label } from '@gravity-ui/uikit'

import { type TPostStatus } from '@/types'

import { POST_STATUS_LABELS, POST_STATUS_THEMES } from './PostStatusLabel.data'

export const PostStatusLabel = ({ status }: { status: TPostStatus }) => (
  <Label size="s" theme={POST_STATUS_THEMES[status]}>
    {POST_STATUS_LABELS[status]}
  </Label>
)
