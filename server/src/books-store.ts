import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { BookSummary } from '@sodoroom/shared'
import { dbPath } from './paths.ts'

export type BookRow = {
  id: string
  shelf_id: string
  author_browser_id: string
  author_name: string
  title: string
  markdown: string
  created_at: string
  updated_at: string
}

export type BooksStore = {
  listByShelf: (shelfId: string, browserId: string) => BookSummary[]
  counts: () => Record<string, number>
  countShelf: (shelfId: string) => number
  get: (bookId: string) => BookRow | undefined
  save: (input: {
    shelfId: string
    bookId: string | null
    browserId: string
    authorName: string
    title: string
    markdown: string
  }) => BookRow | { error: string }
  close: () => void
}

export const openBooksStore = (filePath = dbPath): BooksStore => {
  mkdirSync(path.dirname(filePath), { recursive: true })
  const db = new DatabaseSync(filePath)
  db.exec(`
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      shelf_id TEXT NOT NULL,
      author_browser_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      title TEXT NOT NULL,
      markdown TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `)

  const listStmt = db.prepare(
    'SELECT id, title, author_name, author_browser_id, updated_at, length(markdown) AS chars FROM books WHERE shelf_id = ? ORDER BY updated_at DESC',
  )
  const getStmt = db.prepare('SELECT * FROM books WHERE id = ?')
  const countsStmt = db.prepare('SELECT shelf_id, COUNT(*) AS n FROM books GROUP BY shelf_id')
  const countShelfStmt = db.prepare('SELECT COUNT(*) AS n FROM books WHERE shelf_id = ?')
  const insertStmt = db.prepare(
    `INSERT INTO books (id, shelf_id, author_browser_id, author_name, title, markdown, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  return {
    listByShelf: (shelfId, browserId) => {
      const rows = listStmt.all(shelfId) as Array<{
        id: string
        title: string
        author_name: string
        author_browser_id: string
        updated_at: string
        chars: number
      }>
      return rows.map((row) => ({
        id: row.id,
        title: row.title,
        authorName: row.author_name,
        updatedAt: row.updated_at,
        mine: row.author_browser_id === browserId,
        chars: row.chars,
      }))
    },
    counts: () => {
      const out: Record<string, number> = {}
      for (const row of countsStmt.all() as Array<{ shelf_id: string; n: number }>) {
        out[row.shelf_id] = row.n
      }
      return out
    },
    countShelf: (shelfId) => {
      const row = countShelfStmt.get(shelfId) as { n: number } | undefined
      return row?.n ?? 0
    },
    get: (bookId) => getStmt.get(bookId) as BookRow | undefined,
    save: ({ shelfId, bookId, browserId, authorName, title, markdown }) => {
      const now = new Date().toISOString()
      if (!bookId) {
        const id = randomUUID()
        insertStmt.run(id, shelfId, browserId, authorName, title, markdown, now, now)
        return getStmt.get(id) as BookRow
      }
      return { error: 'locked' }
    },
    close: () => {
      db.close()
    },
  }
}
