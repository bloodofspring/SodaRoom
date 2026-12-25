export type THttpErrorResponse<T = unknown> = {
  data?: T
  status: number
  statusText: string
  headers?: Record<string, string>
}

export class HttpClientError<T = unknown> extends Error {
  readonly code?: string

  readonly config?: unknown

  readonly response?: THttpErrorResponse<T>

  constructor(
    message: string,
    code: string | undefined,
    config: unknown,
    response: THttpErrorResponse<T> | undefined,
  ) {
    super(message)
    this.name = 'HttpClientError'
    this.code = code
    this.config = config
    this.response = response
  }
}

export type TAppHttpRequestConfig = {
  headers?: Record<string, string>
  params?: Record<string, string | number | boolean | null | undefined>
  data?: unknown
  signal?: AbortSignal
  /**
  A 401 of this request is expected by the caller and must not expire the session.
  */
  skipUnauthorized?: boolean
}

export type THttpClientResponse<T = unknown> = {
  data: T
  status: number
  statusText: string
  headers: Record<string, string>
}

export type TAppHttpClient = {
  get: <T = unknown>(url: string, config?: TAppHttpRequestConfig) => Promise<THttpClientResponse<T>>
  post: <T = unknown>(
    url: string,
    data?: unknown,
    config?: TAppHttpRequestConfig,
  ) => Promise<THttpClientResponse<T>>
  put: <T = unknown>(
    url: string,
    data?: unknown,
    config?: TAppHttpRequestConfig,
  ) => Promise<THttpClientResponse<T>>
  delete: <T = unknown>(
    url: string,
    config?: TAppHttpRequestConfig,
  ) => Promise<THttpClientResponse<T>>
  request: <T = unknown>(
    config: TAppHttpRequestConfig & { url: string; method: string },
  ) => Promise<THttpClientResponse<T>>
  onUnauthorized?: (() => void) | null
}
