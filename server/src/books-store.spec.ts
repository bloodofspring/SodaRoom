import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { openBooksStore } from './books-store.ts'

const browserA = '550e8400-e29b-41d4-a716-446655440000'
const browserB = '550e8400-e29b-41d4-a716-446655440001'

describe('books store', () => {
  it('locks a signed book for every browser', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'sodoroom-'))
    const store = openBooksStore(path.join(dir, 'test.sqlite'))
    const created = store.save({
      shelfId: 'shelf-1',
      bookId: null,
      browserId: browserA,
      authorName: 'Ada',
      title: 'Note',
      markdown: 'Hello',
    })
    expect('error' in created).toBe(false)
    if ('error' in created) {
      return
    }
    expect(
      store.save({
        shelfId: 'shelf-1',
        bookId: created.id,
        browserId: browserB,
        authorName: 'Bob',
        title: 'Hacked',
        markdown: 'No',
      }),
    ).toEqual({ error: 'locked' })
    expect(
      store.save({
        shelfId: 'shelf-1',
        bookId: created.id,
        browserId: browserA,
        authorName: 'Ada',
        title: 'Note 2',
        markdown: 'Updated',
      }),
    ).toEqual({ error: 'locked' })
    expect(store.listByShelf('shelf-1', browserA)[0]?.mine).toBe(true)
    expect(store.listByShelf('shelf-1', browserA)[0]?.chars).toBe(5)
    expect(store.listByShelf('shelf-1', browserB)[0]?.mine).toBe(false)
    expect(store.countShelf('shelf-1')).toBe(1)
    expect(store.counts()['shelf-1']).toBe(1)
    store.close()
  })
})
