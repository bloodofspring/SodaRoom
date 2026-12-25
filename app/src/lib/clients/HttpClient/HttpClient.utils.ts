const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const toHeaderRecord = (headers: unknown): Record<string, unknown> => {
  if (!isRecord(headers)) {
    return {}
  }

  return typeof headers.toJSON === 'function' ? toHeaderRecord(headers.toJSON()) : headers
}

/**
Flattens axios response headers into a plain record with lower-case keys.
*/
export const headersToRecord = (headers: unknown): Record<string, string> => {
  const record = toHeaderRecord(headers)
  const result: Record<string, string> = {}

  Object.entries(record).forEach(([key, value]) => {
    if (value === undefined || value === null) {
      return
    }

    result[key.toLowerCase()] = String(Array.isArray(value) ? value[0] : value)
  })

  return result
}

/**
 * Reads a non-negative integer header. Returns `null` for an absent, negative,
 * or non-finite value; `Retry-After` is seconds, not an HTTP date, in this API.
 */
export const getHeaderInt = (
  headers: Record<string, string> | undefined,
  name: string,
): number | null => {
  const raw = headers?.[name.toLowerCase()]

  if (raw === undefined || raw === '') {
    return null
  }

  const parsed = Number(raw)

  return !Number.isSafeInteger(parsed) || parsed < 0 ? null : parsed
}
