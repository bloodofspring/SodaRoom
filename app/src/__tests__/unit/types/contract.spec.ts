import {
  type TCreatePostRequest,
  type TErrorResponse,
  type TLoginRequest,
  type TPostListItem,
  type TPostListResponse,
  type TPostResponse,
  type TPostStatus,
  type TRevisionKind,
  type TRevisionListItem,
  type TRevisionListResponse,
  type TRevisionResponse,
  type TRevisionSource,
  type TSessionResponse,
  type TUpdatePostRequest,
} from '@/types'

const session: TSessionResponse = { id: 1, role: 'admin' }
const login: TLoginRequest = { identifier: 'admin', password: 'secret' }
const post: TPostResponse = {
  id: 1,
  title: '',
  content: '<p>text</p>',
  slug: 'post-1',
  status: 'draft',
  version: 1,
  published_at: null,
  created_at: '2023-01-01T00:00:00Z',
  updated_at: '2023-01-01T00:00:00Z',
  deleted_at: null,
}
const listItem: TPostListItem = {
  id: 1,
  title: '',
  slug: 'post-1',
  status: 'published',
  published_at: null,
  created_at: '2023-01-01T00:00:00Z',
  updated_at: '2023-01-01T00:00:00Z',
  excerpt: 'text',
}
const list: TPostListResponse = { items: [listItem], total: 1, limit: 20, offset: 0 }
const newPostPayload: TCreatePostRequest = { content: 'text' }
const updateRequest: TUpdatePostRequest = {
  title: '',
  content: '',
  status: 'draft',
  version: 1,
}
const revisionItem: TRevisionListItem = {
  id: 10,
  created_at: '2023-01-01T00:00:00Z',
  kind: 'revision',
  source: 'import',
  title: '',
  size: 0,
}
const revision: TRevisionResponse = { ...revisionItem, post_id: 1, content: '' }
const revisionList: TRevisionListResponse = {
  items: [revisionItem],
  total: 1,
  limit: 20,
  offset: 0,
}
const error: TErrorResponse = { error: 'version conflict' }

const keys = (value: object): string[] =>
  Object.keys(value).toSorted((left, right) => left.localeCompare(right))

describe('wire types match architecture §4.2 key-for-key', () => {
  it('LoginRequest', () => {
    expect(keys(login)).toEqual(['identifier', 'password'])
  })

  it('SessionResponse', () => {
    expect(keys(session)).toEqual(['id', 'role'])
  })

  it('PostResponse', () => {
    expect(keys(post)).toEqual([
      'content',
      'created_at',
      'deleted_at',
      'id',
      'published_at',
      'slug',
      'status',
      'title',
      'updated_at',
      'version',
    ])
  })

  it('PostListItem has no content, version or deleted_at', () => {
    expect(keys(listItem)).toEqual([
      'created_at',
      'excerpt',
      'id',
      'published_at',
      'slug',
      'status',
      'title',
      'updated_at',
    ])
  })

  it('PostListResponse', () => {
    expect(keys(list)).toEqual(['items', 'limit', 'offset', 'total'])
  })

  it('CreatePostRequest', () => {
    expect(keys(newPostPayload)).toEqual(['content'])
  })

  it('UpdatePostRequest', () => {
    expect(keys(updateRequest)).toEqual(['content', 'status', 'title', 'version'])
  })

  it('RevisionListItem', () => {
    expect(keys(revisionItem)).toEqual(['created_at', 'id', 'kind', 'size', 'source', 'title'])
  })

  it('RevisionResponse adds post_id and content', () => {
    expect(keys(revision)).toEqual([
      'content',
      'created_at',
      'id',
      'kind',
      'post_id',
      'size',
      'source',
      'title',
    ])
  })

  it('RevisionListResponse', () => {
    expect(keys(revisionList)).toEqual(['items', 'limit', 'offset', 'total'])
  })

  it('ErrorResponse is a string message', () => {
    expect(keys(error)).toEqual(['error'])
  })

  it('keeps the exact unions', () => {
    const statuses: TPostStatus[] = ['published', 'draft', 'private']
    const kinds: TRevisionKind[] = ['revision', 'autosave']
    const sources: TRevisionSource[] = ['import', 'edit', 'restore', 'restore-snapshot']

    expect(statuses).toHaveLength(3)
    expect(kinds).toHaveLength(2)
    expect(sources).toHaveLength(4)
    expect(listItem.published_at).toBeNull()
    expect(post.deleted_at).toBeNull()
    expect(post.title).toBe('')
    expect(revisionItem.size).toBe(0)
  })
})
