export type TPostStatus = 'published' | 'draft' | 'private'

export type TPostResponse = {
  id: number
  title: string
  content: string
  slug: string
  status: TPostStatus
  version: number
  published_at: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export type TPostListItem = {
  id: number
  title: string
  slug: string
  status: TPostStatus
  published_at: string | null
  created_at: string
  updated_at: string
  excerpt: string
}

export type TPostListResponse = {
  items: TPostListItem[]
  total: number
  limit: number
  offset: number
}

export type TCreatePostRequest = {
  title?: string
  content: string
  status?: TPostStatus
  slug?: string
}

export type TUpdatePostRequest = {
  title: string
  content: string
  status: TPostStatus
  slug?: string
  version: number
}
