/* eslint-disable max-lines -- one suite covers the whole editor contract */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { HttpResponse, delay, http } from 'msw'

import { POSTS_ENDPOINT, postEndpoint } from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import { setMockSession } from '@/__mocks__/fixtures/mockDb'
import { PostEditorPage } from '@/ui/pages/PostEditorPage'
import { fetchPost } from '@/store/slices/Posts'
import { type TPostResponse } from '@/types'

import { createTestStore, renderWithStore } from '../testUtils'

const mockReplace = jest.fn()
const routeState = { id: '1' }

jest.mock('next/navigation', () => ({
  useParams: () => ({ id: routeState.id }),
  useRouter: () => ({ replace: mockReplace, push: jest.fn() }),
}))

const getTitleInput = () => screen.getByLabelText<HTMLInputElement>('Заголовок')
const getContentInput = () => screen.getByLabelText<HTMLTextAreaElement>('Текст')

const createdPost: TPostResponse = {
  id: 5,
  title: 'Заголовок',
  content: '<p>body</p>',
  slug: 'post-5',
  status: 'draft',
  version: 1,
  published_at: null,
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
  deleted_at: null,
}

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'bypass' })
})

beforeEach(() => {
  mockReplace.mockReset()
  routeState.id = '1'
})

afterEach(() => {
  resetServerMocks()
})

afterAll(() => {
  server.close()
})

describe('PostEditorPage', () => {
  it('shows a focused retryable error when the edit load fails, then recovers', async () => {
    setMockSession(true)

    let calls = 0

    server.use(
      http.get(postEndpoint(1), async () => {
        calls += 1

        if (calls === 1) {
          return HttpResponse.json({ error: 'internal error' }, { status: 500 })
        }

        await delay(50)

        return HttpResponse.json({ ...createdPost, id: 1, title: 'Первый пост архива', version: 3 })
      }),
    )

    const store = createTestStore()

    renderWithStore(<PostEditorPage mode="edit" />, store)

    const error = await screen.findByTestId('editor-load-error')

    expect(error).toHaveAttribute('role', 'alert')

    await waitFor(() => expect(error).toHaveFocus())
    expect(screen.queryByRole('heading', { name: 'Редактирование записи' })).not.toBeInTheDocument()

    fireEvent.click(within(error).getByRole('button', { name: 'Повторить' }))

    expect(
      await screen.findByRole('heading', { name: 'Редактирование записи' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(getTitleInput().value).toBe('Первый пост архива'))
  })

  it('shows the load error instead of the stale cached form', async () => {
    setMockSession(true)

    const store = createTestStore()

    await store.dispatch(fetchPost(1))

    server.use(
      http.get(postEndpoint(1), () =>
        HttpResponse.json({ error: 'internal error' }, { status: 500 }),
      ),
    )

    renderWithStore(<PostEditorPage mode="edit" />, store)

    expect(await screen.findByTestId('editor-load-error')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Редактирование записи' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeInTheDocument()
  })

  it('sends the exact create payload and navigates to the created post', async () => {
    let sentBody: Record<string, unknown> | null = null

    server.use(
      http.post(POSTS_ENDPOINT, async ({ request }) => {
        sentBody = (await request.json()) as Record<string, unknown>

        return HttpResponse.json(createdPost, {
          status: 201,
          headers: { Location: postEndpoint(5) },
        })
      }),
    )

    const store = createTestStore()
    renderWithStore(<PostEditorPage mode="create" />, store)

    expect(await screen.findByText('Новая запись')).toBeInTheDocument()
    expect(
      screen.getByText('Оставьте поле пустым, чтобы сервер сформировал слаг сам.'),
    ).toBeInTheDocument()

    fireEvent.change(getTitleInput(), { target: { value: 'Заголовок' } })
    fireEvent.change(getContentInput(), { target: { value: '<p>body</p>' } })
    fireEvent.click(screen.getByTestId('editor-save'))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/posts/5'))
    expect(sentBody).toEqual({ content: '<p>body</p>', status: 'draft', title: 'Заголовок' })
  })

  it('moves focus to the edit heading after the post loads and for a not-found route', async () => {
    setMockSession(true)

    const store = createTestStore()

    const view = renderWithStore(<PostEditorPage mode="edit" />, store)

    const heading = await screen.findByRole('heading', { name: 'Редактирование записи' })

    await waitFor(() => expect(heading).toHaveFocus())

    view.unmount()
    routeState.id = '999'

    renderWithStore(<PostEditorPage mode="edit" />, store)

    const notFound = await screen.findByRole('heading', { name: 'Запись не найдена.' })

    await waitFor(() => expect(notFound).toHaveFocus())
  })

  it('initializes once from the fetched post and sends version without an unchanged slug', async () => {
    setMockSession(true)

    const captured: { body: { version?: number; slug?: string } | null } = { body: null }

    server.use(
      http.put(postEndpoint(1), async ({ request }) => {
        captured.body = (await request.json()) as { version?: number; slug?: string }

        return HttpResponse.json({ ...createdPost, id: 1, version: 4 })
      }),
    )

    const store = createTestStore()
    renderWithStore(<PostEditorPage mode="edit" />, store)

    expect(await screen.findByText('Редактирование записи')).toBeInTheDocument()

    await waitFor(() => expect(getTitleInput().value).toBe('Первый пост архива'))
    expect(screen.getByText('Оставьте пустым, чтобы сохранить текущий слаг.')).toBeInTheDocument()

    fireEvent.change(getContentInput(), { target: { value: '<p>edited</p>' } })
    fireEvent.click(screen.getByTestId('editor-save'))

    await waitFor(() => expect(captured.body).not.toBeNull())
    expect(captured.body).toMatchObject({ version: 3 })
    expect(captured.body?.slug).toBeUndefined()
    const saved = await screen.findByTestId('editor-saved')

    expect(saved).toHaveAttribute('role', 'status')

    await waitFor(() => expect(saved).toHaveFocus())
    expect(store.getState().posts.editor.version).toBe(4)
  })

  it('offers reload and explicit overwrite on a version conflict', async () => {
    setMockSession(true)

    const versions: number[] = []

    server.use(
      http.put(postEndpoint(1), async ({ request }) => {
        const body = (await request.json()) as { version: number }

        versions.push(body.version)

        return versions.length === 1
          ? HttpResponse.json(
              { error: 'version conflict' },
              { status: 409, headers: { 'X-Current-Version': '9' } },
            )
          : HttpResponse.json({ ...createdPost, id: 1, version: body.version + 1 })
      }),
    )

    const store = createTestStore()
    renderWithStore(<PostEditorPage mode="edit" />, store)

    await waitFor(() => expect(getTitleInput().value).toBe('Первый пост архива'))

    fireEvent.change(getContentInput(), { target: { value: '<p>mine</p>' } })
    fireEvent.click(screen.getByTestId('editor-save'))

    const conflict = await screen.findByTestId('editor-conflict')

    expect(conflict).toHaveAttribute('role', 'alert')

    await waitFor(() => expect(conflict).toHaveFocus())

    fireEvent.click(screen.getByTestId('editor-conflict-reload'))

    const reloadDialog = await screen.findByRole('dialog', {
      name: 'Загрузить последнюю версию?',
    })

    await waitFor(() => expect(reloadDialog).toHaveAttribute('aria-modal', 'true'))
    fireEvent.click(within(reloadDialog).getByRole('button', { name: 'Отмена' }))

    fireEvent.click(screen.getByTestId('editor-conflict-overwrite'))

    await waitFor(() => expect(versions).toHaveLength(2))
    expect(versions[1]).toBe(9)
  })

  it('classifies a slug 409 at the slug field', async () => {
    setMockSession(true)

    server.use(
      http.put(postEndpoint(1), () =>
        HttpResponse.json({ error: 'slug already exists' }, { status: 409 }),
      ),
    )

    const store = createTestStore()
    renderWithStore(<PostEditorPage mode="edit" />, store)

    await waitFor(() => expect(getTitleInput().value).toBe('Первый пост архива'))

    fireEvent.change(screen.getByLabelText('Слаг'), { target: { value: 'taken-slug' } })
    fireEvent.change(getContentInput(), { target: { value: '<p>x</p>' } })
    fireEvent.click(screen.getByTestId('editor-save'))

    expect(await screen.findByText('Этот слаг уже занят. Укажите другой.')).toBeInTheDocument()

    const slug = screen.getByLabelText<HTMLInputElement>('Слаг')

    await waitFor(() => expect(slug).toHaveFocus())
    expect(slug).toHaveAttribute('aria-invalid', 'true')

    expect(slug).toHaveAccessibleDescription('Укажите другой слаг.')

    expect(screen.queryByText(/Серверная версия/)).not.toBeInTheDocument()

    fireEvent.change(slug, { target: { value: 'another-slug' } })

    expect(screen.queryByTestId('editor-slug-conflict')).not.toBeInTheDocument()
    expect(slug).not.toHaveAttribute('aria-invalid')
  })

  it('clears a server error when the draft changes', async () => {
    setMockSession(true)
    server.use(
      http.post(POSTS_ENDPOINT, () =>
        HttpResponse.json({ error: 'invalid request body' }, { status: 400 }),
      ),
    )

    const store = createTestStore()

    renderWithStore(<PostEditorPage mode="create" />, store)

    fireEvent.change(getContentInput(), { target: { value: '<p>x</p>' } })
    fireEvent.click(screen.getByTestId('editor-save'))

    expect(await screen.findByTestId('editor-error')).toBeInTheDocument()

    fireEvent.change(getContentInput(), { target: { value: '<p>fixed</p>' } })

    expect(screen.queryByTestId('editor-error')).not.toBeInTheDocument()
  })

  it('cannot overwrite without a server version and keeps reload available', async () => {
    setMockSession(true)

    let putCalls = 0

    server.use(
      http.put(postEndpoint(1), async () => {
        putCalls += 1

        return HttpResponse.json({ error: 'version conflict' }, { status: 409 })
      }),
    )

    const store = createTestStore()

    renderWithStore(<PostEditorPage mode="edit" />, store)

    await waitFor(() => expect(getTitleInput().value).toBe('Первый пост архива'))

    fireEvent.change(getContentInput(), { target: { value: '<p>x</p>' } })
    fireEvent.click(screen.getByTestId('editor-save'))

    const conflict = await screen.findByTestId('editor-conflict')

    expect(
      within(conflict).getByText('Серверная версия неизвестна — загрузите последнюю версию.'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('editor-conflict-overwrite')).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByTestId('editor-conflict-reload')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('editor-conflict-overwrite'))

    await waitFor(() => expect(putCalls).toBe(1))
  })

  it('blocks save above 1 MiB with a byte counter and explicit limit copy', () => {
    const store = createTestStore()

    renderWithStore(<PostEditorPage mode="create" />, store)
    fireEvent.change(getContentInput(), { target: { value: 'x'.repeat(1024 * 1024 + 1) } })

    const save = screen.getByTestId('editor-save')

    expect(save).toBeDisabled()
    expect(save).toHaveAttribute('aria-describedby', 'editor-save-reason')
    expect(screen.getByText(/1\.0 МБ из 1 МиБ/)).toBeInTheDocument()
    expect(screen.getByText('Превышен лимит 1 МиБ — сохранить нельзя.')).toBeInTheDocument()
    expect(screen.getByText('Сохранение недоступно, пока в полях есть ошибки.')).toBeInTheDocument()
  })

  it('associates the empty-content error with the field, focuses it and announces it', async () => {
    const store = createTestStore()

    renderWithStore(<PostEditorPage mode="create" />, store)

    fireEvent.click(screen.getByTestId('editor-save'))

    const content = getContentInput()

    expect(content).toHaveFocus()
    expect(content).toHaveAttribute('aria-invalid', 'true')

    expect(content).toHaveAccessibleDescription('Текст записи не может быть пустым.')

    expect(screen.getByTestId('editor-content-error')).toHaveAttribute('role', 'alert')
  })

  it('renders the title limit as an associated field error and explains the disabled save', () => {
    const store = createTestStore()

    renderWithStore(<PostEditorPage mode="create" />, store)

    const title = getTitleInput()

    fireEvent.change(title, { target: { value: 'x'.repeat(501) } })

    expect(title).toHaveAttribute('aria-invalid', 'true')
    expect(title).toHaveAttribute('aria-describedby')
    expect(screen.getByText('Заголовок не длиннее 500 символов.')).toBeInTheDocument()
    expect(screen.getByTestId('editor-save')).toBeDisabled()
    expect(screen.getByTestId('editor-save')).toHaveAttribute(
      'aria-describedby',
      'editor-save-reason',
    )
  })

  it('keeps Save focusable and aria-busy while the update is in flight', async () => {
    setMockSession(true)
    server.use(
      http.put(postEndpoint(1), async () => {
        await delay(100)

        return HttpResponse.json({ ...createdPost, id: 1, version: 4 })
      }),
    )

    const store = createTestStore()

    renderWithStore(<PostEditorPage mode="edit" />, store)

    await waitFor(() => expect(getTitleInput().value).toBe('Первый пост архива'))

    fireEvent.change(getContentInput(), { target: { value: '<p>slow</p>' } })

    const save = screen.getByTestId('editor-save')

    fireEvent.click(save)

    await waitFor(() => expect(save).toHaveAttribute('aria-busy', 'true'))
    expect(save).not.toBeDisabled()

    await waitFor(() => expect(store.getState().posts.editor.version).toBe(4))
  })
})
