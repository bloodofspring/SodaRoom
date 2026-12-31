import type { MapManifest } from './map.ts'
import {
  isBookId,
  isBrowserId,
  isShelfId,
  sanitizeChat,
  sanitizeMarkdown,
  sanitizeName,
  sanitizeTitle,
} from './validate.ts'

export type PlayerSnapshot = {
  id: string
  name: string
  x: number
  y: number
}

export type BookSummary = {
  id: string
  title: string
  authorName: string
  updatedAt: string
  mine: boolean
  chars: number
}

export type ClientMessage =
  | { type: 'join'; name: string; browserId: string }
  | { type: 'move'; dx: number; dy: number }
  | { type: 'moveTo'; tx: number; ty: number }
  | { type: 'chat'; text: string }
  | { type: 'shelfOpen'; shelfId: string }
  | { type: 'bookGet'; shelfId: string; bookId: string }
  | {
      type: 'bookSave'
      shelfId: string
      bookId: string | null
      title: string
      markdown: string
    }

export type ServerMessage =
  | {
      type: 'welcome'
      playerId: string
      x: number
      y: number
      map: Pick<MapManifest, 'width' | 'height' | 'tileSize' | 'chunkSize' | 'seed'>
      shelfBooks: Record<string, number>
    }
  | { type: 'snapshot'; players: PlayerSnapshot[] }
  | { type: 'playerJoin'; player: PlayerSnapshot }
  | { type: 'playerLeave'; playerId: string }
  | { type: 'chat'; playerId: string; text: string; x: number; y: number }
  | { type: 'shelf'; shelfId: string; books: BookSummary[]; height: number }
  | { type: 'shelfBooks'; shelfId: string; count: number }
  | {
      type: 'book'
      id: string
      shelfId: string
      title: string
      markdown: string
      authorName: string
      updatedAt: string
      canEdit: boolean
    }
  | { type: 'error'; code: string; message: string }

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  return value as Record<string, unknown>
}

const asInt = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) ? value : null

const asDir = (value: unknown) => {
  if (value === -1 || value === 0 || value === 1) {
    return value
  }
  return null
}

export const parseClientMessage = (raw: unknown): ClientMessage | null => {
  const data = asRecord(raw)
  if (!data || typeof data.type !== 'string') {
    return null
  }

  switch (data.type) {
    case 'join': {
      const name = sanitizeName(data.name)
      if (!name || !isBrowserId(data.browserId)) {
        return null
      }
      return { type: 'join', name, browserId: data.browserId }
    }
    case 'move': {
      const dx = asDir(data.dx)
      const dy = asDir(data.dy)
      if (dx === null || dy === null) {
        return null
      }
      return { type: 'move', dx, dy }
    }
    case 'moveTo': {
      const tx = asInt(data.tx)
      const ty = asInt(data.ty)
      if (tx === null || ty === null) {
        return null
      }
      return { type: 'moveTo', tx, ty }
    }
    case 'chat': {
      const text = sanitizeChat(data.text)
      if (!text) {
        return null
      }
      return { type: 'chat', text }
    }
    case 'shelfOpen': {
      if (!isShelfId(data.shelfId)) {
        return null
      }
      return { type: 'shelfOpen', shelfId: data.shelfId }
    }
    case 'bookGet': {
      if (!isShelfId(data.shelfId) || !isBookId(data.bookId)) {
        return null
      }
      return { type: 'bookGet', shelfId: data.shelfId, bookId: data.bookId }
    }
    case 'bookSave': {
      const markdown = sanitizeMarkdown(data.markdown)
      if (!isShelfId(data.shelfId) || markdown === null) {
        return null
      }
      if (data.bookId !== null && !isBookId(data.bookId)) {
        return null
      }
      if (typeof data.title !== 'string') {
        return null
      }
      const title = sanitizeTitle(data.title) ?? ''
      return {
        type: 'bookSave',
        shelfId: data.shelfId,
        bookId: data.bookId,
        title,
        markdown,
      }
    }
    default:
      return null
  }
}

export const parseJsonMessage = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}
