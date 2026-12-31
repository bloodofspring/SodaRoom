import type { ShelfRecord } from '@sodoroom/shared'
import { describe, expect, it, vi } from 'vitest'
import { copy } from './copy.ts'
import { SHELF_PROMPT_ACTIONS, runShelfAction, type ShelfAction, type ShelfActionHandlers } from './shelf-actions.ts'

const shelf: ShelfRecord = { id: 'shelf-1', tx: 3, ty: 4, height: 2 }

const handlers = (): ShelfActionHandlers => ({ openShelf: vi.fn(), newBook: vi.fn() })

describe('runShelfAction', () => {
  it('dispatches view to openShelf and returns true', () => {
    const spy = handlers()
    expect(runShelfAction('view', { shelf, blocked: false }, spy)).toBe(true)
    expect(spy.openShelf).toHaveBeenCalledWith(shelf)
    expect(spy.newBook).not.toHaveBeenCalled()
  })

  it('dispatches new to newBook and returns true', () => {
    const spy = handlers()
    expect(runShelfAction('new', { shelf, blocked: false }, spy)).toBe(true)
    expect(spy.newBook).toHaveBeenCalledWith(shelf)
    expect(spy.openShelf).not.toHaveBeenCalled()
  })

  it('does nothing without a nearby shelf', () => {
    const spy = handlers()
    for (const action of ['view', 'new'] as ShelfAction[]) {
      expect(runShelfAction(action, { shelf: null, blocked: false }, spy)).toBe(false)
    }
    expect(spy.openShelf).not.toHaveBeenCalled()
    expect(spy.newBook).not.toHaveBeenCalled()
  })

  it('does nothing while blocked by an open panel or chat', () => {
    const spy = handlers()
    for (const action of ['view', 'new'] as ShelfAction[]) {
      expect(runShelfAction(action, { shelf, blocked: true }, spy)).toBe(false)
    }
    expect(spy.openShelf).not.toHaveBeenCalled()
    expect(spy.newBook).not.toHaveBeenCalled()
  })
})

describe('SHELF_PROMPT_ACTIONS', () => {
  it('lists view then new with the copy labels and aria labels', () => {
    expect(SHELF_PROMPT_ACTIONS).toEqual([
      { action: 'view', label: copy.shelfActionView, ariaLabel: copy.shelfActionViewLabel },
      { action: 'new', label: copy.shelfActionNew, ariaLabel: copy.shelfActionNewLabel },
    ])
    expect(SHELF_PROMPT_ACTIONS.map((item) => item.action)).toEqual(['view', 'new'])
  })

  it('keeps every visible label inside its accessible name', () => {
    for (const item of SHELF_PROMPT_ACTIONS) {
      expect(item.ariaLabel.toLowerCase()).toContain(item.label.toLowerCase())
    }
  })

  it('keeps the keyboard hint strings unchanged', () => {
    expect(copy.shelfPrompt(3)).toBe('F — посмотреть · N — книга · 3 книги')
    expect(copy.hint).toBe('WASD или клик — идти, Enter — чат, F — полка или закрыть, N — новая книга')
    expect(copy.shelfCount(3)).toBe('3 книги')
  })
})
