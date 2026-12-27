import { describe, expect, it } from 'vitest'
import { parseClientMessage } from './protocol.ts'

describe('parseClientMessage', () => {
  it('accepts a valid join', () => {
    expect(
      parseClientMessage({
        type: 'join',
        name: '  Ada  ',
        browserId: '550e8400-e29b-41d4-a716-446655440000',
      }),
    ).toEqual({
      type: 'join',
      name: 'Ada',
      browserId: '550e8400-e29b-41d4-a716-446655440000',
    })
  })

  it('rejects empty names and accepts diagonal moves', () => {
    expect(
      parseClientMessage({
        type: 'join',
        name: '   ',
        browserId: '550e8400-e29b-41d4-a716-446655440000',
      }),
    ).toBeNull()
    expect(parseClientMessage({ type: 'move', dx: 1, dy: 1 })).toEqual({
      type: 'move',
      dx: 1,
      dy: 1,
    })
  })

  it('ignores unknown types', () => {
    expect(parseClientMessage({ type: 'explode' })).toBeNull()
  })

  it('keeps an empty book title so the server can reject it', () => {
    expect(
      parseClientMessage({
        type: 'bookSave',
        shelfId: 'shelf-1',
        bookId: null,
        title: '   ',
        markdown: 'Hello',
      }),
    ).toEqual({
      type: 'bookSave',
      shelfId: 'shelf-1',
      bookId: null,
      title: '',
      markdown: 'Hello',
    })
  })
})
