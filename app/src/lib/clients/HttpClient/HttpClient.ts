import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios'

import {
  HttpClientError,
  type TAppHttpClient,
  type TAppHttpRequestConfig,
  type THttpClientResponse,
  type THttpErrorResponse,
} from './HttpClient.types'
import { headersToRecord } from './HttpClient.utils'

/**
One request budget: a hung backend must not leave a spinner forever.
*/
const REQUEST_TIMEOUT_MS = 30_000

interface IInitHttpClientProps {
  baseUrl: string
  /**
  Mock mode serves relative requests through MSW, so an empty base URL is valid.
  */
  isMockingEnabled?: boolean
  withCredentials?: boolean
  onUnauthorized?: () => void
  timeoutMs?: number
}

type TInternalRequestConfig = TAppHttpRequestConfig & {
  url: string
  method: string
}

const isAxiosResponse = (value: unknown): value is AxiosResponse =>
  typeof value === 'object' && value !== null && 'status' in value && 'config' in value

const normalizeError = (error: unknown, config: unknown): HttpClientError => {
  if (error instanceof HttpClientError) {
    return error
  }

  if (axios.isAxiosError(error)) {
    if (isAxiosResponse(error.response)) {
      const response: THttpErrorResponse = {
        data: error.response.data,
        status: error.response.status,
        statusText: error.response.statusText,
        headers: headersToRecord(error.response.headers),
      }

      return new HttpClientError(
        error.message || `Request failed with status ${response.status}`,
        response.status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST',
        config,
        response,
      )
    }

    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return new HttpClientError(error.message, 'ERR_TIMEOUT', config, undefined)
    }

    return error.code === 'ERR_CANCELED'
      ? new HttpClientError(error.message, 'ERR_CANCELED', config, undefined)
      : new HttpClientError(error.message, 'ERR_NETWORK', config, undefined)
  }

  const message = error instanceof Error ? error.message : 'Network error'

  return new HttpClientError(message, 'ERR_NETWORK', config, undefined)
}

const toResponse = <T>(response: AxiosResponse<T>): THttpClientResponse<T> => ({
  data: response.status === 204 || response.data === '' ? (null as T) : response.data,
  status: response.status,
  statusText: response.statusText,
  headers: headersToRecord(response.headers),
})

export const initHttpClient = ({
  baseUrl,
  isMockingEnabled = false,
  withCredentials = true,
  onUnauthorized,
  timeoutMs = REQUEST_TIMEOUT_MS,
}: IInitHttpClientProps): TAppHttpClient => {
  const instance = axios.create({
    baseURL: baseUrl,
    withCredentials,
    timeout: timeoutMs,
    headers: { Accept: 'application/json' },
  })

  let unauthorizedHandler = onUnauthorized ?? null

  const request = async <T>(config: TInternalRequestConfig): Promise<THttpClientResponse<T>> => {
    if (!isMockingEnabled && baseUrl.trim() === '') {
      throw new HttpClientError(
        'NEXT_PUBLIC_API_BASE_URL is not configured',
        'ERR_CONFIG',
        config,
        undefined,
      )
    }

    const axiosConfig: AxiosRequestConfig = {
      url: config.url,
      method: config.method,
      data: config.data,
      params: config.params,
      signal: config.signal,
      headers: {
        ...(config.data !== undefined && { 'Content-Type': 'application/json' }),
        ...config.headers,
      },
    }

    try {
      const response = await instance.request<T>(axiosConfig)

      return toResponse<T>(response)
    } catch (error_) {
      const error = normalizeError(error_, config)

      if (error.response?.status === 401 && !config.skipUnauthorized) {
        unauthorizedHandler?.()
      }

      throw error
    }
  }

  const client: TAppHttpClient = {
    get onUnauthorized() {
      return unauthorizedHandler
    },
    set onUnauthorized(value) {
      unauthorizedHandler = value ?? null
    },
    request: <T>(config: TAppHttpRequestConfig & { url: string; method: string }) =>
      request<T>(config),
    get: <T>(url: string, config?: TAppHttpRequestConfig) =>
      request<T>({ ...config, method: 'get', url }),
    post: <T>(url: string, data?: unknown, config?: TAppHttpRequestConfig) =>
      request<T>({ ...config, method: 'post', url, data }),
    put: <T>(url: string, data?: unknown, config?: TAppHttpRequestConfig) =>
      request<T>({ ...config, method: 'put', url, data }),
    delete: <T>(url: string, config?: TAppHttpRequestConfig) =>
      request<T>({ ...config, method: 'delete', url }),
  }

  return client
}
