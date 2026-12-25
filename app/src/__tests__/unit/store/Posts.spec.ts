/* eslint-disable max-lines -- one suite covers the whole Posts slice contract */
import { HttpResponse, delay, http } from 'msw'

import { POSTS_ENDPOINT } from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import { setMockRevisionConflict, setMockSession } from '@/__mocks__/fixtures/mockDb'
import {
  createPost,
  deletePost,
  fetchPost,
  fetchPosts,
  fetchRevision,
  fetchRevisions,
  purgePost,
  restorePost,
  restoreRevision,
  updatePost,
} from '@/store/slices/Posts'

import { createTestStore } from '../testUtils'

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'bypass' })
})

afterEach(() => {
  resetServerMocks()
})

afterAll(() => {
  server.close()
})

const PREFILLED_CONTENT =
  '<!-- wp:paragraph -->\n<p>Первый абзац архива с <strong>разметкой</strong>.</p>\n<!-- /wp:paragraph -->'

describe('list', () => {
  it('stores the anonymous published-only envelope and omits the status filter', async () => {
    const store = createTestStore()

    await store.dispatch(fetchPosts({ limit: 20, offset: 0 }))

    const { list } = store.getState().posts

    expect(list.items.map((item) => item.id)).toEqual([2, 1])
    expect(list.total).toBe(2)
    expect(list.status).toBeNull()
    expect(list.error).toBeNull()
  })

  it('ignores an older response when the filter changes quickly', async () => {
    setMockSession(true)

    const item = (id: number) => ({
      id,
      title: `Post ${id}`,
      slug: `post-${id}`,
      status: 'draft',
      published_at: null,
      created_at: '2023-01-10T09:00:00Z',
      updated_at: '2023-01-10T09:00:00Z',
      excerpt: 'excerpt',
    })

    server.use(
      http.get(POSTS_ENDPOINT, async ({ request }) => {
        const status = new URL(request.url).searchParams.get('status')

        await delay(status === 'draft' ? 10 : 60)

        return HttpResponse.json({
          items: [item(status === 'draft' ? 3 : 1)],
          total: 1,
          limit: 20,
          offset: 0,
        })
      }),
    )

    const store = createTestStore()
    const first = store.dispatch(fetchPosts({ limit: 20, offset: 0, status: null }))
    const second = store.dispatch(fetchPosts({ limit: 20, offset: 0, status: 'draft' }))

    await Promise.all([first, second])

    expect(store.getState().posts.list.status).toBe('draft')
    expect(store.getState().posts.list.items[0]?.id).toBe(3)
  })

  it('stores an authenticated status filter and its envelope', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(fetchPosts({ limit: 20, offset: 0, status: 'draft' }))

    const { list } = store.getState().posts

    expect(list.items.map((item) => item.id)).toEqual([3])
    expect(list.status).toBe('draft')
  })
})

describe('detail', () => {
  it('caches an entity and marks a 404 as not found', async () => {
    const store = createTestStore()

    await store.dispatch(fetchPost(1))
    expect(store.getState().posts.entities[1]?.title).toBe('Первый пост архива')

    await store.dispatch(fetchPost(999))
    expect(store.getState().posts.detail.isNotFound).toBe(true)
    expect(store.getState().posts.detail.error).toBeNull()
  })
})

describe('create', () => {
  it('stores the created entity, server slug and version', async () => {
    setMockSession(true)

    const store = createTestStore()

    const result = await store.dispatch(
      createPost({ title: 'Hello World', content: '<p>body</p>' }),
    )

    expect(createPost.fulfilled.match(result)).toBe(true)

    if (!createPost.fulfilled.match(result)) {
      throw new Error('create did not fulfill')
    }

    const created = result.payload

    expect(created.slug).toBe('hello-world')
    expect(store.getState().posts.editor.id).toBe(created.id)
    expect(store.getState().posts.editor.version).toBe(1)
    expect(store.getState().posts.list.items[0]?.id).toBe(created.id)
  })

  it('maps a create slug collision to the slug field', async () => {
    setMockSession(true)

    const store = createTestStore()

    const result = await store.dispatch(createPost({ content: '<p>x</p>', slug: 'chernovik' }))

    expect(result.type).toBe('posts/createPost/rejected')
    expect(store.getState().posts.editor.conflict).toEqual({
      reason: 'slug',
      currentVersion: null,
    })
    expect(store.getState().posts.editor.error).toBeNull()
  })

  it('maps a 413 to the too-large kind', async () => {
    setMockSession(true)

    const store = createTestStore()
    const oversized = 'x'.repeat(1024 * 1024 + 1)

    await store.dispatch(createPost({ content: oversized }))

    expect(store.getState().posts.editor.error?.kind).toBe('tooLarge')
  })

  it('maps a 400 message to the form-level error', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(createPost({ content: ' '.repeat(3) }))

    expect(store.getState().posts.editor.error).toEqual({
      kind: 'invalid',
      message: 'content: must not be empty',
    })
  })
})

describe('update', () => {
  it('adopts the incremented version so two consecutive saves succeed', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(fetchPost(1))
    await store.dispatch(
      updatePost({
        id: 1,
        body: { title: 'Title', content: '<p>one</p>', status: 'draft', version: 3 },
      }),
    )

    expect(store.getState().posts.editor.version).toBe(4)

    const second = await store.dispatch(
      updatePost({
        id: 1,
        body: { title: 'Title', content: '<p>two</p>', status: 'draft', version: 4 },
      }),
    )

    expect(second.type).toBe('posts/updatePost/fulfilled')
    expect(store.getState().posts.editor.version).toBe(5)
  })

  it('classifies a 409 by the body literal and keeps the server version', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(
      updatePost({
        id: 1,
        body: { title: 'T', content: '<p>x</p>', status: 'draft', version: 1 },
      }),
    )

    expect(store.getState().posts.editor.conflict).toEqual({
      reason: 'version',
      currentVersion: 3,
    })
  })

  it('classifies a slug 409 without version wording', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(
      updatePost({
        id: 1,
        body: {
          title: 'T',
          content: '<p>x</p>',
          status: 'draft',
          slug: 'chernovik',
          version: 3,
        },
      }),
    )

    expect(store.getState().posts.editor.conflict).toEqual({
      reason: 'slug',
      currentVersion: null,
    })
  })
})

describe('delete, restore, purge', () => {
  it('deletes, keeps the one-shot notice and restores the entity', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(fetchPost(1))
    await store.dispatch(deletePost(1))

    expect(store.getState().posts.pendingRestoreId).toBe(1)
    expect(store.getState().posts.pendingRestoreTitle).toBe('Первый пост архива')
    expect(store.getState().posts.entities[1]).toBeUndefined()
    expect(store.getState().posts.list.items.some((item) => item.id === 1)).toBe(false)

    await store.dispatch(restorePost(1))

    expect(store.getState().posts.entities[1]?.id).toBe(1)
    expect(store.getState().posts.pendingRestoreId).toBeNull()
  })

  it('treats delete 404 as already gone without a restore notice', async () => {
    setMockSession(true)

    const store = createTestStore()

    const result = await store.dispatch(deletePost(999))

    expect(result.type).toBe('posts/deletePost/fulfilled')
    expect(store.getState().posts.pendingRestoreId).toBeNull()
  })

  it('treats restore 409 post is not deleted as already live', async () => {
    setMockSession(true)

    const store = createTestStore()

    const result = await store.dispatch(restorePost(2))

    expect(result.type).toBe('posts/restorePost/fulfilled')
    expect(store.getState().posts.pendingRestoreId).toBeNull()
  })

  it('maps purge of a live post to notDeleted', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(purgePost(2))

    expect(store.getState().posts.lifecycle.error?.kind).toBe('notDeleted')
  })

  it('purges a deleted post', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(deletePost(1))

    const result = await store.dispatch(purgePost(1))

    expect(result.type).toBe('posts/purgePost/fulfilled')
    expect(store.getState().posts.entities[1]).toBeUndefined()
    expect(store.getState().posts.pendingRestoreId).toBeNull()
  })
})

describe('revisions', () => {
  it('stores metadata and a full body', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(fetchRevisions({ postId: 1, limit: 20, offset: 0 }))
    expect(store.getState().posts.revisions.items).toHaveLength(3)
    expect(store.getState().posts.revisions.items[0]?.kind).toBe('autosave')

    await store.dispatch(fetchRevision({ postId: 1, revisionId: 102 }))
    expect(store.getState().posts.revisions.selected?.content).toContain('разметкой')
  })

  it('restores a revision, appends exactly two rows and keeps the title', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(fetchRevisions({ postId: 1, limit: 20, offset: 0 }))
    await store.dispatch(restoreRevision({ postId: 1, revisionId: 102 }))

    const { revisions } = store.getState().posts
    const [newest, snapshot] = revisions.items

    expect(revisions.total).toBe(5)
    expect(newest?.source).toBe('restore')
    expect(snapshot?.source).toBe('restore-snapshot')

    await store.dispatch(fetchRevision({ postId: 1, revisionId: newest?.id ?? 0 }))

    const restoredBody = store.getState().posts.revisions.selected?.content

    expect(restoredBody).toContain('разметкой')

    await store.dispatch(fetchRevision({ postId: 1, revisionId: snapshot?.id ?? 0 }))

    const snapshotBody = store.getState().posts.revisions.selected?.content
    const entity = store.getState().posts.entities[1]

    expect(entity?.title).toBe('Первый пост архива')
    expect(entity?.content).toBe(restoredBody)
    expect(snapshotBody).toBe(PREFILLED_CONTENT)
  })

  it('keeps the pre-restore body in the snapshot', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(fetchPost(1))
    await store.dispatch(fetchRevisions({ postId: 1, limit: 20, offset: 0 }))
    await store.dispatch(restoreRevision({ postId: 1, revisionId: 101 }))

    const snapshot = store.getState().posts.revisions.items[1]

    expect(snapshot?.source).toBe('restore-snapshot')

    await store.dispatch(fetchRevision({ postId: 1, revisionId: snapshot?.id ?? 0 }))

    expect(store.getState().posts.revisions.selected?.content).toBe(PREFILLED_CONTENT)
  })

  it('maps a revision restore 409 to a conflict with the server version', async () => {
    setMockSession(true)
    setMockRevisionConflict(9)

    const store = createTestStore()

    await store.dispatch(restoreRevision({ postId: 1, revisionId: 102 }))

    expect(store.getState().posts.revisions.conflict).toEqual({ currentVersion: 9 })
    expect(store.getState().posts.revisions.isRestoring).toBe(false)
  })

  it('maps a missing revision to not found', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(fetchRevisions({ postId: 999, limit: 20, offset: 0 }))
    expect(store.getState().posts.revisions.isNotFound).toBe(true)

    await store.dispatch(fetchRevision({ postId: 1, revisionId: 9999 }))
    expect(store.getState().posts.revisions.selectedError?.kind).toBe('notFound')
  })
})
