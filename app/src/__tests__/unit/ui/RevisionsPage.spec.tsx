/* eslint-disable max-lines -- one suite covers revisions list, viewer and restore */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { HttpResponse, delay, http } from 'msw'
import { type ReactNode } from 'react'

import { postRevisionEndpoint, postRevisionRestoreEndpoint, postRevisionsEndpoint } from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import {
  setMockRevisionConflict,
  setMockSession,
  setMockWriteFailure,
} from '@/__mocks__/fixtures/mockDb'
import { RevisionsPage } from '@/ui/pages/RevisionsPage'

import { createTestStore, renderWithStore } from '../testUtils'

const routeState = { id: '1' }

jest.mock('next/navigation', () => ({
  useParams: () => ({ id: routeState.id }),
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
  routeState.id = '1'
})

afterEach(() => {
  resetServerMocks()
})

afterAll(() => {
  server.close()
})

describe('RevisionsPage', () => {
  it('lists metadata and labels autosaves', async () => {
    setMockSession(true)

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    expect(await screen.findByText('Автосохранение')).toBeInTheDocument()
    expect(screen.getByText('Импорт')).toBeInTheDocument()
    expect(screen.getAllByText('Ревизия').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Просмотреть: .*ID 103/ })).toBeInTheDocument()
  })

  it('renders the not-found state when the revisions load returns 404', async () => {
    setMockSession(true)
    routeState.id = '999'

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    expect(await screen.findByText('Запись не найдена.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'К списку записей' })).toBeInTheDocument()
  })

  it('renders an empty history as a valid state', async () => {
    setMockSession(true)

    server.use(
      http.get(postRevisionsEndpoint(1), () =>
        HttpResponse.json({ items: [], total: 0, limit: 20, offset: 0 }),
      ),
    )

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    const emptyLabels = await screen.findAllByText('История версий пуста.')

    expect(emptyLabels.length).toBeGreaterThan(0)
  })

  it('shows deployment/CORS copy and no retry on a 403 revisions list failure', async () => {
    setMockSession(true)
    server.use(
      http.get(postRevisionsEndpoint(1), () =>
        HttpResponse.json({ error: 'forbidden' }, { status: 403 }),
      ),
    )

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    const alert = await screen.findByTestId('revisions-error')

    expect(alert).toHaveTextContent('настройкам доступа (CORS/Origin)')
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
  })

  it('shows deployment/CORS copy in the revision viewer on a 403', async () => {
    setMockSession(true)
    server.use(
      http.get(postRevisionEndpoint(1, 103), () =>
        HttpResponse.json({ error: 'forbidden' }, { status: 403 }),
      ),
    )

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    await screen.findByText('Автосохранение')

    fireEvent.click(screen.getByRole('button', { name: /Просмотреть: .*ID 103/ }))

    const dialog = await screen.findByRole('dialog', { name: 'Версия' })
    const error = await within(dialog).findByTestId('revision-viewer-error')

    expect(error).toHaveTextContent('настройкам доступа (CORS/Origin)')
  })

  it('shows deployment/CORS copy and no retry when a restore returns 403', async () => {
    setMockSession(true)
    setMockWriteFailure(403)

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    await screen.findByText('Автосохранение')

    fireEvent.click(screen.getByRole('button', { name: /Восстановить: .*ID 103/ }))

    const dialog = await screen.findByRole('dialog', { name: 'Восстановить эту версию?' })

    fireEvent.click(within(dialog).getByRole('button', { name: 'Восстановить' }))

    const alert = await screen.findByTestId('revisions-error')

    expect(alert).toHaveTextContent('настройкам доступа (CORS/Origin)')
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
  })

  it('announces and focuses the load error, then moves focus to the results status on retry', async () => {
    setMockSession(true)

    let calls = 0

    server.use(
      http.get(postRevisionsEndpoint(1), async () => {
        calls += 1

        if (calls === 1) {
          return HttpResponse.json({ error: 'internal error' }, { status: 500 })
        }

        await delay(100)

        return HttpResponse.json({ items: [], total: 0, limit: 20, offset: 0 })
      }),
    )

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    const alert = await screen.findByTestId('revisions-error')

    expect(alert).toHaveAttribute('role', 'alert')

    await waitFor(() => expect(alert).toHaveFocus())
    fireEvent.click(within(alert).getByRole('button', { name: 'Повторить' }))

    expect(screen.getByTestId('revisions-results-status')).toHaveFocus()
  })

  it('opens the sanitized revision body in a named dialog', async () => {
    setMockSession(true)

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    await screen.findByText('Автосохранение')

    fireEvent.click(screen.getByRole('button', { name: /Просмотреть: .*ID 103/ }))

    const dialog = await screen.findByRole('dialog', { name: 'Версия' })

    await waitFor(() => expect(dialog).toHaveAttribute('aria-modal', 'true'))
    expect(await within(dialog).findByText('Автосохранённый текст.')).toBeInTheDocument()
  })

  it('announces the revision viewer loading state to assistive technology', async () => {
    setMockSession(true)
    server.use(
      http.get(postRevisionEndpoint(1, 103), async () => {
        await delay(100)

        return HttpResponse.json({
          id: 103,
          post_id: 1,
          created_at: '2024-03-05T12:20:00Z',
          kind: 'autosave',
          source: 'edit',
          title: '',
          size: 10,
          content: '<p>loaded body</p>',
        })
      }),
    )

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    await screen.findByText('Автосохранение')

    fireEvent.click(screen.getByRole('button', { name: /Просмотреть: .*ID 103/ }))

    const dialog = await screen.findByRole('dialog', { name: 'Версия' })
    const loading = await within(dialog).findByRole('status')

    expect(loading).toHaveAttribute('aria-busy', 'true')
    expect(within(loading).getByText('Загрузка версии…')).toBeInTheDocument()
    expect(await within(dialog).findByText('loaded body')).toBeInTheDocument()
  })

  it('explains the +2 append-only restore and restores the revision', async () => {
    setMockSession(true)

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    await screen.findByText('Автосохранение')

    fireEvent.click(screen.getAllByText('Восстановить')[0] as HTMLElement)

    const restoreDialog = await screen.findByRole('dialog', {
      name: 'Восстановить эту версию?',
    })

    await waitFor(() => expect(restoreDialog).toHaveAttribute('aria-modal', 'true'))
    expect(within(restoreDialog).getByText(/две версии/)).toBeInTheDocument()
    expect(within(restoreDialog).getByText(/Ничего не удаляется/)).toBeInTheDocument()
    expect(within(restoreDialog).getByText(/текущий заголовок сохраняется/)).toBeInTheDocument()

    fireEvent.click(within(restoreDialog).getByRole('button', { name: 'Восстановить' }))

    const restored = await screen.findByTestId('revisions-restored')

    expect(restored).toHaveAttribute('role', 'status')

    await waitFor(() => expect(restored).toHaveFocus())
    expect(
      within(restored).getByText('Версия восстановлена. История пополнилась двумя записями.'),
    ).toBeInTheDocument()
    await waitFor(() => expect(store.getState().posts.revisions.total).toBe(5))
  })

  it('keeps the restore footer focusable and aria-busy while restoring', async () => {
    setMockSession(true)
    server.use(
      http.post(postRevisionRestoreEndpoint(1, 103), async () => {
        await delay(500)

        return HttpResponse.json({
          id: 1,
          title: 'Первый пост архива',
          content: '<p>restored</p>',
          slug: 'pervyy-post-arkhiva',
          status: 'published',
          version: 4,
          published_at: '2023-05-01T10:00:00Z',
          created_at: '2023-01-10T09:00:00Z',
          updated_at: '2024-03-05T12:30:00Z',
          deleted_at: null,
        })
      }),
    )

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    await screen.findByText('Автосохранение')

    fireEvent.click(screen.getByRole('button', { name: /Восстановить: .*ID 103/ }))

    const dialog = await screen.findByRole('dialog', { name: 'Восстановить эту версию?' })
    const confirm = within(dialog).getByRole('button', { name: 'Восстановить' })

    fireEvent.click(confirm)

    await waitFor(() => expect(confirm).toHaveAttribute('aria-busy', 'true'))
    expect(confirm).not.toBeDisabled()
  })

  it('shows the conflict state with the server version after a restore 409', async () => {
    setMockSession(true)
    setMockRevisionConflict(9)

    const store = createTestStore()

    renderWithStore(<RevisionsPage />, store)

    await screen.findByText('Автосохранение')

    fireEvent.click(screen.getAllByText('Восстановить')[0] as HTMLElement)

    const confirmButton = screen.getAllByRole('button', { name: 'Восстановить' }).at(-1)

    if (confirmButton === undefined) {
      throw new Error('restore confirm button not found')
    }

    fireEvent.click(confirmButton)

    const conflict = await screen.findByTestId('revisions-conflict')

    expect(conflict).toHaveAttribute('role', 'alert')

    await waitFor(() => expect(conflict).toHaveFocus())
    expect(within(conflict).getByText(/Серверная версия: 9/)).toBeInTheDocument()
  })
})
