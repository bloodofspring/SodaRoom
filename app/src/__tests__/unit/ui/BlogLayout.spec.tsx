import { fireEvent, screen, waitFor } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { type ReactNode } from 'react'

import { postEndpoint } from '@/api'
import { resetServerMocks, server } from '@/__mocks__/server'
import { setMockSession } from '@/__mocks__/fixtures/mockDb'
import { deletePost } from '@/store/slices/Posts'
import { consumeExpiredNotice, sessionExpired, signIn } from '@/store/slices/Auth'
import { BlogLayout } from '@/ui/layouts/BlogLayout'

import { createTestStore, renderWithStore } from '../testUtils'

const routeState = { pathname: '/posts' }
const mockReplace = jest.fn()

jest.mock('next/navigation', () => ({
  usePathname: () => routeState.pathname,
  useRouter: () => ({ push: jest.fn(), replace: mockReplace }),
}))

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({
    'aria-current': ariaCurrent,
    children,
    className,
    href,
  }: {
    'aria-current'?: 'page'
    children: ReactNode
    className?: string
    href: string
  }) => (
    <a aria-current={ariaCurrent} className={className} href={href}>
      {children}
    </a>
  ),
}))

const authenticate = (store: ReturnType<typeof createTestStore>) => {
  store.dispatch(
    signIn.fulfilled({ actor: { id: 1, role: 'admin' }, returnTo: null }, 'test', {
      identifier: 'admin',
      password: 'admin',
    }),
  )
}

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'bypass' })
})

beforeEach(() => {
  routeState.pathname = '/posts'
  mockReplace.mockReset()
})

afterEach(() => {
  resetServerMocks()
})

afterAll(() => {
  server.close()
})

describe('BlogLayout', () => {
  it('offers a skip link and a single main landmark', () => {
    const store = createTestStore()

    renderWithStore(
      <BlogLayout>
        <p>page</p>
      </BlogLayout>,
      store,
    )

    expect(screen.getByRole('link', { name: 'Перейти к содержимому' })).toHaveAttribute(
      'href',
      '#app-content',
    )
    expect(screen.getByRole('main')).toHaveAttribute('id', 'app-content')
    expect(screen.getAllByRole('main')).toHaveLength(1)
  })

  it('renders no empty navigation landmark when anonymous', () => {
    const store = createTestStore()

    renderWithStore(
      <BlogLayout>
        <p>page</p>
      </BlogLayout>,
      store,
    )

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('marks the current navigation route for an authenticated admin', () => {
    routeState.pathname = '/posts/new'

    const store = createTestStore()

    authenticate(store)

    renderWithStore(
      <BlogLayout>
        <p>page</p>
      </BlogLayout>,
      store,
    )

    const nav = screen.getByRole('navigation', { name: 'Разделы архива' })

    expect(nav).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Новая запись' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Архив' })).not.toHaveAttribute('aria-current')
  })

  it('redirects to /login with returnTo when a public action expires the session', async () => {
    setMockSession(true)
    server.use(
      http.delete(postEndpoint(1), () =>
        HttpResponse.json({ error: 'invalid credentials' }, { status: 401 }),
      ),
    )

    const store = createTestStore()

    authenticate(store)

    renderWithStore(
      <BlogLayout>
        <button
          type="button"
          onClick={() => {
            store.dispatch(deletePost(1))
          }}
        >
          delete
        </button>
      </BlogLayout>,
      store,
    )

    fireEvent.click(screen.getByRole('button', { name: 'delete' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(store.getState().auth.status).toBe('unauthenticated')
    expect(store.getState().auth.error.expiredNotice).toBe(true)
    expect(store.getState().auth.returnTo).toBe('/posts')
  })

  it('does not redirect after the expired notice has been consumed', () => {
    const store = createTestStore()

    authenticate(store)
    store.dispatch(sessionExpired())
    store.dispatch(consumeExpiredNotice())

    renderWithStore(
      <BlogLayout>
        <p>public</p>
      </BlogLayout>,
      store,
    )

    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('marks the archive link current on the list route', () => {
    const store = createTestStore()

    authenticate(store)

    renderWithStore(
      <BlogLayout>
        <p>page</p>
      </BlogLayout>,
      store,
    )

    expect(screen.getByRole('link', { name: 'Архив' })).toHaveAttribute('aria-current', 'page')
  })
})
