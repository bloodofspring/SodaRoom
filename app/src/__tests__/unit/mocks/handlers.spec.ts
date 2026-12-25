import { AuthApiMethods, BlogApiClient, POSTS_ENDPOINT, PostsApiMethods, postEndpoint } from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import {
  setMockLogoutFailure,
  setMockSession,
  setMockWriteFailure,
} from '@/__mocks__/fixtures/mockDb'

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

describe('MSW matrix', () => {
  it('models logout 401, 403 and 500 without touching document.cookie', async () => {
    await expect(AuthApiMethods.signOut()).resolves.toBeUndefined()

    setMockSession(true)
    setMockLogoutFailure(403)
    await expect(AuthApiMethods.signOut()).rejects.toMatchObject({ response: { status: 403 } })

    setMockLogoutFailure(500)
    await expect(AuthApiMethods.signOut()).rejects.toMatchObject({ response: { status: 500 } })

    setMockLogoutFailure(null)
    await expect(AuthApiMethods.signOut()).resolves.toBeUndefined()

    expect(document.cookie).not.toContain('bs_session')
  })

  it('models write 403 and 500', async () => {
    setMockSession(true)

    setMockWriteFailure(403)
    await expect(PostsApiMethods.createPost({ content: 'x' })).rejects.toMatchObject({
      response: { status: 403, data: { error: 'forbidden' } },
    })

    setMockWriteFailure(500)
    await expect(PostsApiMethods.createPost({ content: 'x' })).rejects.toMatchObject({
      response: { status: 500, data: { error: 'internal error' } },
    })
  })

  it('returns 400 for an invalid list filter and limit', async () => {
    await expect(
      BlogApiClient.get(POSTS_ENDPOINT, {
        params: { limit: 20, offset: 0, status: 'bogus' },
      }),
    ).rejects.toMatchObject({ response: { status: 400 } })

    await expect(PostsApiMethods.fetchPosts({ limit: 500, offset: 0 })).rejects.toMatchObject({
      response: { status: 400 },
    })
  })

  it('emits Location on create and X-Current-Version on a version conflict', async () => {
    setMockSession(true)

    const created = await BlogApiClient.post(POSTS_ENDPOINT, { content: 'x' })

    expect(created.status).toBe(201)
    expect(created.headers.location).toMatch(/^\/api\/v1\/posts\/\d+$/)

    const versionError = await captureRejection(
      BlogApiClient.put(postEndpoint(1), {
        title: 't',
        content: 'c',
        status: 'draft',
        version: 1,
      }),
    )

    expect(versionError).toMatchObject({
      response: { status: 409, headers: { 'x-current-version': '3' } },
    })
  })

  it('serves distinct 409 bodies for version and slug conflicts', async () => {
    setMockSession(true)

    const versionConflict = await captureRejection(
      PostsApiMethods.updatePost(1, {
        title: 't',
        content: 'c',
        status: 'draft',
        version: 1,
      }),
    )

    expect(versionConflict).toMatchObject({
      response: { status: 409, data: { error: 'version conflict' } },
    })

    const slugConflict = await captureRejection(
      PostsApiMethods.updatePost(1, {
        title: 't',
        content: 'c',
        status: 'draft',
        slug: 'chernovik',
        version: 3,
      }),
    )

    expect(slugConflict).toMatchObject({
      response: { status: 409, data: { error: 'slug already exists' } },
    })
  })

  it('serves the 413 body-limit envelope', async () => {
    setMockSession(true)

    await expect(
      PostsApiMethods.createPost({ content: 'x'.repeat(1024 * 1024 + 1) }),
    ).rejects.toMatchObject({
      response: { status: 413, data: { error: 'request body too large' } },
    })
  })

  it('serves 404 for a missing post even with a session', async () => {
    setMockSession(true)

    await expect(PostsApiMethods.fetchPost(999)).rejects.toMatchObject({
      response: { status: 404, data: { error: 'post not found' } },
    })
  })
})
