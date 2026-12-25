import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { type ReactNode } from 'react'
import { HttpResponse, delay, http } from 'msw'

import { postEndpoint } from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import { setMockSession } from '@/__mocks__/fixtures/mockDb'
import { signIn } from '@/store/slices/Auth'
import { PostDetailPage } from '@/ui/pages/PostDetailPage'

import { createTestStore, renderWithStore } from '../testUtils'

const mockPush = jest.fn()
const routeState = { id: '1' }

jest.mock('next/navigation', () => ({
  useParams: () => ({ id: routeState.id }),
  useRouter: () => ({ push: mockPush, replace: jest.fn() }),
}))

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'bypass' })
})

beforeEach(() => {
  mockPush.mockReset()
  routeState.id = '1'
})

afterEach(() => {
  resetServerMocks()
})

afterAll(() => {
  server.close()
})

describe('PostDetailPage', () => {
  it('renders the not-found state for a non-integer route segment', () => {
    routeState.id = 'not-an-id'

    const store = createTestStore()

    renderWithStore(<PostDetailPage />, store)

    expect(screen.getByText('Запись не найдена.')).toBeInTheDocument()
  })

  it('renders not found for an anonymous draft and never says Forbidden', async () => {
    routeState.id = '3'

    const store = createTestStore()

    renderWithStore(<PostDetailPage />, store)

    expect(await screen.findByTestId('post-not-found')).toBeInTheDocument()
    expect(screen.queryByText(/Forbidden/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Доступ запрещён/i)).not.toBeInTheDocument()
  })

  it('renders a published post publicly without admin controls', async () => {
    const store = createTestStore()

    renderWithStore(<PostDetailPage />, store)

    expect(await screen.findByText('Первый пост архива')).toBeInTheDocument()
    expect(screen.getByText('разметкой')).toBeInTheDocument()
    expect(screen.queryByText('Редактировать')).not.toBeInTheDocument()
    expect(screen.queryByText('История версий')).not.toBeInTheDocument()
    expect(screen.queryByText('Удалить')).not.toBeInTheDocument()
  })

  it('shows admin actions and the version label when authenticated', async () => {
    const store = createTestStore()

    store.dispatch(
      signIn.fulfilled({ actor: { id: 1, role: 'admin' }, returnTo: null }, 'test', {
        identifier: 'admin',
        password: 'admin',
      }),
    )

    renderWithStore(<PostDetailPage />, store)

    expect(await screen.findByText('Редактировать')).toBeInTheDocument()
    expect(screen.getByText('История версий')).toBeInTheDocument()
    expect(screen.getByText('Версия 3')).toBeInTheDocument()
  })

  it('deletes after confirmation and navigates to the list', async () => {
    setMockSession(true)

    const store = createTestStore()

    store.dispatch(
      signIn.fulfilled({ actor: { id: 1, role: 'admin' }, returnTo: null }, 'test', {
        identifier: 'admin',
        password: 'admin',
      }),
    )

    renderWithStore(<PostDetailPage />, store)

    fireEvent.click(await screen.findByTestId('post-delete'))

    const dialog = await screen.findByRole('dialog', { name: 'Удалить запись?' })

    await waitFor(() => expect(dialog).toHaveAttribute('aria-modal', 'true'))
    expect(within(dialog).getByText('Удалить запись?')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Отмена' })).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Удалить' }))

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/posts'))
    expect(store.getState().posts.pendingRestoreId).toBe(1)
  })

  it('keeps the delete dialog open, announces the failure inside it and clears no data', async () => {
    setMockSession(true)
    server.use(
      http.delete(postEndpoint(1), () =>
        HttpResponse.json({ error: 'internal error' }, { status: 500 }),
      ),
    )

    const store = createTestStore()

    store.dispatch(
      signIn.fulfilled({ actor: { id: 1, role: 'admin' }, returnTo: null }, 'test', {
        identifier: 'admin',
        password: 'admin',
      }),
    )

    renderWithStore(<PostDetailPage />, store)

    fireEvent.click(await screen.findByTestId('post-delete'))

    const dialog = await screen.findByRole('dialog', { name: 'Удалить запись?' })

    fireEvent.click(within(dialog).getByRole('button', { name: 'Удалить' }))

    const error = await within(dialog).findByTestId('post-delete-error')

    expect(error).toHaveAttribute('role', 'alert')
    expect(
      within(dialog).getByText('Не удалось удалить запись. Повторите попытку.'),
    ).toBeInTheDocument()

    await waitFor(() => expect(error).toHaveFocus())
    expect(screen.getByRole('dialog', { name: 'Удалить запись?' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Удалить' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Отмена' })).toBeInTheDocument()
    expect(mockPush).not.toHaveBeenCalled()
    expect(store.getState().posts.entities[1]?.id).toBe(1)

    fireEvent.click(within(dialog).getByRole('button', { name: 'Отмена' }))
    fireEvent.click(screen.getByTestId('post-delete'))

    expect(screen.queryByTestId('post-delete-error')).not.toBeInTheDocument()
  })

  it('shows deployment/CORS copy and no retry on a 403 load failure', async () => {
    server.use(
      http.get(postEndpoint(1), () => HttpResponse.json({ error: 'forbidden' }, { status: 403 })),
    )

    const store = createTestStore()

    renderWithStore(<PostDetailPage />, store)

    const alert = await screen.findByTestId('post-error')

    expect(alert).toHaveTextContent('настройкам доступа (CORS/Origin)')
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
  })

  it('keeps the confirming control focusable and aria-busy while deleting', async () => {
    setMockSession(true)
    server.use(
      http.delete(postEndpoint(1), async () => {
        await delay(100)

        return new HttpResponse(null, { status: 204 })
      }),
    )

    const store = createTestStore()

    store.dispatch(
      signIn.fulfilled({ actor: { id: 1, role: 'admin' }, returnTo: null }, 'test', {
        identifier: 'admin',
        password: 'admin',
      }),
    )

    renderWithStore(<PostDetailPage />, store)

    fireEvent.click(await screen.findByTestId('post-delete'))

    const dialog = await screen.findByRole('dialog', { name: 'Удалить запись?' })
    const confirmButton = within(dialog).getByRole('button', { name: 'Удалить' })

    fireEvent.click(confirmButton)

    await waitFor(() => expect(confirmButton).toHaveAttribute('aria-busy', 'true'))
    expect(confirmButton).not.toBeDisabled()

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/posts'))
  })

  it('announces and focuses the load error, then moves focus to loading on retry', async () => {
    let calls = 0

    server.use(
      http.get(postEndpoint(1), async () => {
        calls += 1

        if (calls === 1) {
          return HttpResponse.json({ error: 'internal error' }, { status: 500 })
        }

        await delay(100)

        return HttpResponse.json({
          id: 1,
          title: 'Первый пост архива',
          content: '<p>loaded</p>',
          slug: 'pervyy-post-arkhiva',
          status: 'published',
          version: 3,
          published_at: '2023-05-01T10:00:00Z',
          created_at: '2023-01-10T09:00:00Z',
          updated_at: '2024-03-05T12:30:00Z',
          deleted_at: null,
        })
      }),
    )

    const store = createTestStore()

    renderWithStore(<PostDetailPage />, store)

    const alert = await screen.findByTestId('post-error')

    expect(alert).toHaveAttribute('role', 'alert')

    await waitFor(() => expect(alert).toHaveFocus())
    expect(within(alert).getByRole('button', { name: 'Повторить' })).toBeInTheDocument()

    fireEvent.click(within(alert).getByRole('button', { name: 'Повторить' }))

    await waitFor(() => expect(screen.getByTestId('post-loading')).toHaveFocus())
  })
})
