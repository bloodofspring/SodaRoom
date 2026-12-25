import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { type ReactNode } from 'react'

import { POSTS_ENDPOINT } from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import { setMockSession, setMockWriteFailure } from '@/__mocks__/fixtures/mockDb'
import { PostsPage } from '@/ui/pages/PostsPage'
import { signIn } from '@/store/slices/Auth'
import { deletePost, fetchPost } from '@/store/slices/Posts'

import { createTestStore, renderWithStore } from '../testUtils'

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'bypass' })
})

afterEach(() => {
  resetServerMocks()
})

afterAll(() => {
  server.close()
})

describe('PostsPage', () => {
  it('renders the anonymous published list without a status filter', async () => {
    const store = createTestStore()

    renderWithStore(<PostsPage />, store)

    expect(await screen.findByText('Первый пост архива')).toBeInTheDocument()
    expect(
      screen.getByText('Запись без заголовка: заголовком станет дата архива.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Статус')).not.toBeInTheDocument()
    expect(screen.queryByText('Черновик')).not.toBeInTheDocument()
  })

  it('uses the archive date as the heading for an empty title', async () => {
    const store = createTestStore()

    renderWithStore(<PostsPage />, store)

    expect(await screen.findByRole('link', { name: '02 ноября 2022 г.' })).toBeInTheDocument()
  })

  it('shows a filter for an authenticated session and keeps all live statuses', async () => {
    setMockSession(true)

    const store = createTestStore()

    store.dispatch(
      signIn.fulfilled({ actor: { id: 1, role: 'admin' }, returnTo: null }, 'test', {
        identifier: 'admin',
        password: 'admin',
      }),
    )

    renderWithStore(<PostsPage />, store)

    expect(await screen.findByText('Статус')).toBeInTheDocument()
    const draftLabels = await screen.findAllByText('Черновик')

    expect(draftLabels.length).toBeGreaterThan(0)
    expect(screen.getAllByText('Приватная').length).toBeGreaterThan(0)
  })

  it('renders a filter-aware empty state', async () => {
    server.use(
      http.get(POSTS_ENDPOINT, () =>
        HttpResponse.json({ items: [], total: 0, limit: 20, offset: 0 }),
      ),
    )

    const store = createTestStore()

    renderWithStore(<PostsPage />, store)

    const emptyLabels = await screen.findAllByText('Пока нет записей.')

    expect(emptyLabels.length).toBeGreaterThan(0)

    const results = screen.getByTestId('posts-results')
    const status = screen.getByTestId('posts-results-status')

    expect(results).toHaveAttribute('aria-busy', 'false')
    expect(status).toHaveAttribute('role', 'status')
    expect(status).toHaveAttribute('aria-live', 'polite')
  })

  it('renders an error with a retry action', async () => {
    server.use(
      http.get(POSTS_ENDPOINT, () =>
        HttpResponse.json({ error: 'internal error' }, { status: 500 }),
      ),
    )

    const store = createTestStore()

    renderWithStore(<PostsPage />, store)

    const alert = await screen.findByTestId('posts-error')

    expect(alert).toHaveAttribute('role', 'alert')

    await waitFor(() => expect(alert).toHaveFocus())
    expect(within(alert).getByRole('button', { name: 'Повторить' })).toBeInTheDocument()

    fireEvent.click(within(alert).getByRole('button', { name: 'Повторить' }))

    expect(screen.getByTestId('posts-results-status')).toHaveFocus()
  })

  it('shows deployment/CORS copy and no retry on a 403 list failure', async () => {
    server.use(
      http.get(POSTS_ENDPOINT, () => HttpResponse.json({ error: 'forbidden' }, { status: 403 })),
    )

    const store = createTestStore()

    renderWithStore(<PostsPage />, store)

    const alert = await screen.findByTestId('posts-error')

    expect(alert).toHaveTextContent('настройкам доступа (CORS/Origin)')
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
  })

  it('shows deployment/CORS copy for a 403 lifecycle action', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(fetchPost(1))
    await store.dispatch(deletePost(1))

    setMockWriteFailure(403)

    renderWithStore(<PostsPage />, store)

    fireEvent.click(await screen.findByTestId('restore-post'))

    const alert = await screen.findByTestId('posts-lifecycle-error')

    expect(alert).toHaveTextContent('настройкам доступа (CORS/Origin)')
  })

  it('announces the delete notice as a status and focuses it', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(fetchPost(1))
    await store.dispatch(deletePost(1))

    renderWithStore(<PostsPage />, store)

    const notice = await screen.findByTestId('restore-notice')

    expect(notice).toHaveAttribute('role', 'status')
    expect(notice).toHaveAttribute('aria-live', 'polite')
    expect(within(notice).getByRole('button', { name: 'Восстановить' })).toBeInTheDocument()

    await waitFor(() => expect(notice).toHaveFocus())
  })

  it('announces a failed restore in a focused alert', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(fetchPost(1))
    await store.dispatch(deletePost(1))

    setMockWriteFailure(500)

    renderWithStore(<PostsPage />, store)

    fireEvent.click(await screen.findByTestId('restore-post'))

    const alert = await screen.findByTestId('posts-lifecycle-error')

    expect(alert).toHaveAttribute('role', 'alert')

    await waitFor(() => expect(alert).toHaveFocus())
  })

  it('names the purge dialog and marks it modal', async () => {
    setMockSession(true)

    const store = createTestStore()

    store.dispatch(
      signIn.fulfilled({ actor: { id: 1, role: 'admin' }, returnTo: null }, 'test', {
        identifier: 'admin',
        password: 'admin',
      }),
    )
    await store.dispatch(fetchPost(1))
    await store.dispatch(deletePost(1))

    renderWithStore(<PostsPage />, store)

    fireEvent.click(await screen.findByTestId('purge-post'))

    const dialog = await screen.findByRole('dialog', { name: 'Удалить запись навсегда?' })

    await waitFor(() => expect(dialog).toHaveAttribute('aria-modal', 'true'))
  })

  it('clamps to the first page when a delete reduces total to zero', async () => {
    setMockSession(true)

    let total = 21
    const item = {
      id: 1,
      title: 'Post 1',
      slug: 'post-1',
      status: 'published',
      published_at: '2023-05-01T10:00:00Z',
      created_at: '2023-01-10T09:00:00Z',
      updated_at: '2023-01-10T09:00:00Z',
      excerpt: 'excerpt',
    }

    server.use(
      http.get(POSTS_ENDPOINT, ({ request }) => {
        const offset = Number(new URL(request.url).searchParams.get('offset') ?? 0)

        return HttpResponse.json({
          items: total === 0 ? [] : [item],
          total,
          limit: 20,
          offset,
        })
      }),
    )

    const store = createTestStore()

    renderWithStore(<PostsPage />, store)

    await screen.findByText('Post 1')
    fireEvent.click(screen.getByRole('button', { name: '2' }))

    await waitFor(() => expect(store.getState().posts.list.offset).toBe(20))

    total = 0

    await store.dispatch(deletePost(1))

    await waitFor(() => expect(store.getState().posts.list.offset).toBe(0))

    const emptyLabels = await screen.findAllByText('Пока нет записей.')

    expect(emptyLabels.length).toBeGreaterThan(0)
  })

  it('focuses the stable results status after pagination', async () => {
    const items = Array.from({ length: 20 }, (_, index) => ({
      id: index + 1,
      title: `Post ${index + 1}`,
      slug: `post-${index + 1}`,
      status: 'published',
      published_at: '2023-05-01T10:00:00Z',
      created_at: '2023-01-10T09:00:00Z',
      updated_at: '2023-01-10T09:00:00Z',
      excerpt: 'excerpt',
    }))

    server.use(
      http.get(POSTS_ENDPOINT, () => HttpResponse.json({ items, total: 40, limit: 20, offset: 0 })),
    )

    const store = createTestStore()

    renderWithStore(<PostsPage />, store)

    await screen.findByText('Post 1')

    fireEvent.click(screen.getByRole('button', { name: '2' }))

    expect(screen.getByTestId('posts-results-status')).toHaveFocus()
  })
})
