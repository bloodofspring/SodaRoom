import type { ShelfRecord } from '@sodoroom/shared'
import { copy } from './copy.ts'

export type ShelfAction = 'view' | 'new'

export type ShelfPromptAction = {
  action: ShelfAction
  label: string
  ariaLabel: string
}

export const SHELF_PROMPT_ACTIONS: readonly ShelfPromptAction[] = [
  { action: 'view', label: copy.shelfActionView, ariaLabel: copy.shelfActionViewLabel },
  { action: 'new', label: copy.shelfActionNew, ariaLabel: copy.shelfActionNewLabel },
]

export type ShelfActionState = {
  shelf: ShelfRecord | null
  blocked: boolean
}

export type ShelfActionHandlers = {
  openShelf: (shelf: ShelfRecord) => void
  newBook: (shelf: ShelfRecord) => void
}

export const runShelfAction = (
  action: ShelfAction,
  state: ShelfActionState,
  handlers: ShelfActionHandlers,
) => {
  if (!state.shelf || state.blocked) {
    return false
  }
  if (action === 'view') {
    handlers.openShelf(state.shelf)
  } else {
    handlers.newBook(state.shelf)
  }
  return true
}
