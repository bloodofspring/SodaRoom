import {
  CHAT_MAX,
  MARKDOWN_MAX,
  NAME_MAX,
  TITLE_MAX,
} from './constants.ts'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const sanitizeName = (value: unknown) => {
  if (typeof value !== 'string') {
    return null
  }
  const name = value.replace(/\s+/g, ' ').trim()
  if (name.length === 0 || name.length > NAME_MAX) {
    return null
  }
  return name
}

export const sanitizeChat = (value: unknown) => {
  if (typeof value !== 'string') {
    return null
  }
  const text = value.replace(/\s+/g, ' ').trim()
  if (text.length === 0 || text.length > CHAT_MAX) {
    return null
  }
  return text
}

export const sanitizeTitle = (value: unknown) => {
  if (typeof value !== 'string') {
    return null
  }
  const title = value.replace(/\s+/g, ' ').trim()
  if (title.length === 0 || title.length > TITLE_MAX) {
    return null
  }
  return title
}

export const sanitizeMarkdown = (value: unknown) => {
  if (typeof value !== 'string') {
    return null
  }
  if (value.length > MARKDOWN_MAX) {
    return null
  }
  return value
}

export const isBrowserId = (value: unknown): value is string =>
  typeof value === 'string' && UUID_RE.test(value)

export const isShelfId = (value: unknown): value is string =>
  typeof value === 'string' && /^shelf-\d+$/.test(value)

export const isBookId = (value: unknown): value is string =>
  typeof value === 'string' && UUID_RE.test(value)
