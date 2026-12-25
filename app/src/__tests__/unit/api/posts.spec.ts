import {
  POSTS_ENDPOINT,
  PostsApiMethods,
  postEndpoint,
  postPurgeEndpoint,
  postRestoreEndpoint,
  postRevisionEndpoint,
  postRevisionRestoreEndpoint,
  postRevisionsEndpoint,
} from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import { setMockSession } from '@/__mocks__/fixtures/mockDb'

import { captureRejection } from '../testUtils'

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'bypass' })
})

afterEach(() => {
  resetServerMocks()
})

afterAll(() => {
  server.close()
})

describe('post endpoints', () => {
  it('builds the exact wire paths and has no by-slug method', () => {
    expect(POSTS_ENDPOINT).toBe('/api/v1/posts')
    expect(postEndpoint(7)).toBe('/api/v1/posts/7')
    expect(postRestoreEndpoint(7)).toBe('/api/v1/posts/7/restore')
    expect(postPurgeEndpoint(7)).toBe('/api/v1/posts/7/purge')
    expect(postRevisionsEndpoint(7)).toBe('/api/v1/posts/7/revisions')
    expect(postRevisionEndpoint(7, 3)).toBe('/api/v1/posts/7/revisions/3')
    expect(postRevisionRestoreEndpoint(7, 3)).toBe('/api/v1/posts/7/revisions/3/restore')
    expect('fetchPostBySlug' in PostsApiMethods).toBe(false)
  })
})

describe('PostsApiMethods', () => {
  it('lists published posts anonymously with the pagination envelope', async () => {
    const response = await PostsApiMethods.fetchPosts({ limit: 20, offset: 0 })

    expect(response.items.map((item) => item.status)).toEqual(['published', 'published'])
    expect(response.total).toBe(2)
    expect(response.limit).toBe(20)
    expect(response.offset).toBe(0)
  })

  it('returns 404 for an anonymous draft', async () => {
    await expect(PostsApiMethods.fetchPost(3)).rejects.toMatchObject({
      response: { status: 404, data: { error: 'post not found' } },
    })
  })

  it('creates, updates, deletes, restores and purges with the right verbs', async () => {
    setMockSession(true)

    const created = await PostsApiMethods.createPost({ title: 'New', content: '<p>x</p>' })

    expect(created.id).toBeGreaterThan(0)
    expect(created.slug).not.toBe('')

    const updated = await PostsApiMethods.updatePost(created.id, {
      title: 'New title',
      content: '<p>y</p>',
      status: 'draft',
      version: created.version,
    })

    expect(updated.version).toBe(created.version + 1)

    await expect(PostsApiMethods.deletePost(created.id)).resolves.toBeUndefined()
    await expect(PostsApiMethods.restorePost(created.id)).resolves.toMatchObject({
      id: created.id,
    })
    await expect(PostsApiMethods.purgePost(created.id)).rejects.toMatchObject({
      response: { status: 409, data: { error: 'post is not deleted' } },
    })

    await PostsApiMethods.deletePost(created.id)
    await expect(PostsApiMethods.purgePost(created.id)).resolves.toBeUndefined()
  })

  it('reads revision metadata and a full revision body', async () => {
    setMockSession(true)

    const list = await PostsApiMethods.fetchRevisions(1, { limit: 20, offset: 0 })

    expect(list.total).toBe(3)
    expect(list.items[0]).not.toHaveProperty('content')

    const firstRevision = list.items[0]

    expect(firstRevision).toBeDefined()
    expect(firstRevision).not.toHaveProperty('content')

    const revision = await PostsApiMethods.fetchRevision(1, firstRevision?.id ?? 0)

    expect(revision.post_id).toBe(1)
    expect(typeof revision.content).toBe('string')
  })

  it('restores a revision and returns the updated post', async () => {
    setMockSession(true)

    const restored = await PostsApiMethods.restoreRevision(1, 102)

    expect(restored.id).toBe(1)
    expect(restored.content).toContain('разметкой')
  })

  it('maps a version conflict with X-Current-Version', async () => {
    setMockSession(true)

    const error = await captureRejection(
      PostsApiMethods.updatePost(1, {
        title: 't',
        content: 'c',
        status: 'draft',
        version: 1,
      }),
    )

    expect(error).toMatchObject({
      response: { status: 409, headers: { 'x-current-version': '3' } },
    })
  })
})
