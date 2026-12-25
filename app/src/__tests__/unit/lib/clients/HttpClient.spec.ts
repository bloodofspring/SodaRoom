import { HttpResponse, delay, http } from 'msw'

import { HttpClientError, getHeaderInt, initHttpClient } from '@/lib/clients/HttpClient'
import { closeServerMocks, resetServerMocks, server } from '@/__mocks__/server'

import { captureRejection } from '../../testUtils'

const createClient = (isMockingEnabled = true) =>
  initHttpClient({ baseUrl: '', isMockingEnabled, withCredentials: true })

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'bypass' })
})

afterEach(() => {
  resetServerMocks()
})

afterAll(() => {
  closeServerMocks()
})

describe('HttpClient', () => {
  it('sends credentials and JSON headers and no Authorization header', async () => {
    let seenCredentials: RequestCredentials | null = null
    let seenContentType: string | null = null
    let seenAuthorization: string | null = null

    server.use(
      http.post('/test/echo', async ({ request }) => {
        seenCredentials = request.credentials
        seenContentType = request.headers.get('content-type')
        seenAuthorization = request.headers.get('authorization')

        return HttpResponse.json({ ok: true })
      }),
    )

    const response = await createClient().post('/test/echo', { value: 1 })

    expect(response.data).toEqual({ ok: true })
    expect(seenCredentials).toBe('include')
    expect(seenContentType).toContain('application/json')
    expect(seenAuthorization).toBeNull()
  })

  it('exposes get/post/put/delete/request and no patch', () => {
    const client = createClient()

    expect('get' in client).toBe(true)
    expect('post' in client).toBe(true)
    expect('put' in client).toBe(true)
    expect('delete' in client).toBe(true)
    expect('request' in client).toBe(true)
    expect('patch' in client).toBe(false)
  })

  it('resolves a 204 to null without parsing a body', async () => {
    server.use(http.delete('/test/empty', () => new HttpResponse(null, { status: 204 })))

    const response = await createClient().delete('/test/empty')

    expect(response.status).toBe(204)
    expect(response.data).toBeNull()
  })

  it('rejects with HttpClientError carrying status, data and lower-case headers', async () => {
    server.use(
      http.put('/test/conflict', () =>
        HttpResponse.json(
          { error: 'version conflict' },
          { status: 409, headers: { 'X-Current-Version': '7' } },
        ),
      ),
    )

    await expect(createClient().put('/test/conflict', {})).rejects.toMatchObject({
      name: 'HttpClientError',
      code: 'ERR_BAD_REQUEST',
      response: { status: 409, data: { error: 'version conflict' } },
    })

    const error = await captureRejection(createClient().put('/test/conflict', {}))

    expect(error).toMatchObject({
      response: { headers: { 'x-current-version': '7' } },
    })
  })

  it('calls onUnauthorized for a propagated 401 unless skipUnauthorized is set', async () => {
    server.use(
      http.get('/test/protected', () =>
        HttpResponse.json({ error: 'invalid credentials' }, { status: 401 }),
      ),
    )

    const onUnauthorized = jest.fn()
    const client = initHttpClient({
      baseUrl: '',
      isMockingEnabled: true,
      withCredentials: true,
      onUnauthorized,
    })

    await expect(client.get('/test/protected')).rejects.toBeInstanceOf(HttpClientError)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)

    await expect(client.get('/test/protected', { skipUnauthorized: true })).rejects.toBeInstanceOf(
      HttpClientError,
    )
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('maps an exceeded request budget to ERR_TIMEOUT', async () => {
    server.use(
      http.get('/test/slow', async () => {
        await delay(100)

        return HttpResponse.json({ ok: true })
      }),
    )

    const client = initHttpClient({
      baseUrl: '',
      isMockingEnabled: true,
      timeoutMs: 10,
      withCredentials: true,
    })

    await expect(client.get('/test/slow')).rejects.toMatchObject({
      code: 'ERR_TIMEOUT',
    })
  })

  it('maps a transport failure to ERR_NETWORK', async () => {
    server.use(http.get('/test/network', () => HttpResponse.error()))

    await expect(createClient().get('/test/network')).rejects.toMatchObject({
      code: 'ERR_NETWORK',
    })
  })

  it('throws ERR_CONFIG at request time when mocking is off and the base URL is empty', async () => {
    const client = createClient(false)

    await expect(client.get('/test/anything')).rejects.toMatchObject({
      code: 'ERR_CONFIG',
    })
  })
})

describe('getHeaderInt', () => {
  it('returns a non-negative integer or null', () => {
    expect(getHeaderInt({ 'retry-after': '30' }, 'retry-after')).toBe(30)
    expect(getHeaderInt({ 'x-current-version': '0' }, 'x-current-version')).toBe(0)
    expect(getHeaderInt({ 'retry-after': '-1' }, 'retry-after')).toBeNull()
    expect(getHeaderInt({ 'retry-after': 'soon' }, 'retry-after')).toBeNull()
    expect(getHeaderInt({}, 'retry-after')).toBeNull()
    expect(getHeaderInt(undefined, 'retry-after')).toBeNull()
  })
})
