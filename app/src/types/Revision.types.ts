export type TRevisionKind = 'revision' | 'autosave'

export type TRevisionSource = 'import' | 'edit' | 'restore' | 'restore-snapshot'

export type TRevisionListItem = {
  id: number
  created_at: string
  kind: TRevisionKind
  source: TRevisionSource
  title: string
  size: number
}

export type TRevisionResponse = TRevisionListItem & {
  post_id: number
  content: string
}

export type TRevisionListResponse = {
  items: TRevisionListItem[]
  total: number
  limit: number
  offset: number
}
