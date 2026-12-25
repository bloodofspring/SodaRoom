import { type TPostsEditorDraft } from '@/store/slices/Posts'

export const POST_ID_PATTERN = /^[1-9]\d*$/

export const EMPTY_DRAFT: TPostsEditorDraft = {
  title: '',
  slug: '',
  status: 'draft',
  content: '',
}

export const toDraft = (post: {
  title: string
  slug: string
  status: TPostsEditorDraft['status']
  content: string
}): TPostsEditorDraft => ({
  title: post.title,
  slug: post.slug,
  status: post.status,
  content: post.content,
})
