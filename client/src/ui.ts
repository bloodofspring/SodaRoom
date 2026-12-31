import {
  SHELF_BOOKS_PER_ROW,
  shelfRowCount,
  type BookSummary,
  type ServerMessage,
  type ShelfRecord,
} from '@sodoroom/shared'
import { bookColor, bookFootprint, bookPattern, bookWidth, layoutRowTilts } from './book-look.ts'
import { copy } from './copy.ts'
import { renderMarkdown } from './markdown.ts'
import type { Net } from './net.ts'
import { SHELF_PROMPT_ACTIONS, runShelfAction } from './shelf-actions.ts'

type UiState = {
  shelfId: string | null
  books: BookSummary[]
  shelfBooks: Record<string, number>
}

export const mountUi = (net: Net, onJoined: (name: string) => void) => {
  const root = document.querySelector('#ui-root')
  if (!(root instanceof HTMLElement)) {
    throw new Error('ui root missing')
  }

  const state: UiState = { shelfId: null, books: [], shelfBooks: {} }
  let nearbyShelf: ShelfRecord | null = null

  const toast = (text: string) => {
    root.querySelector('.toast')?.remove()
    const node = document.createElement('div')
    node.className = 'toast pop-in'
    node.setAttribute('role', 'status')
    node.setAttribute('aria-live', 'polite')
    node.textContent = text
    root.append(node)
    window.setTimeout(() => node.remove(), 4200)
  }

  const renderGate = () => {
    root.innerHTML = `
      <div class="gate">
        <form>
          <h1>${copy.title}</h1>
          <label>${copy.nameLabel}<input name="name" maxlength="24" placeholder="${copy.namePlaceholder}" /></label>
          <button type="submit">${copy.enter}</button>
        </form>
      </div>
    `
    const form = root.querySelector('form')
    form?.addEventListener('submit', (event) => {
      event.preventDefault()
      const input = form.querySelector('input')
      const name = input?.value ?? ''
      if (!name.trim()) {
        toast(copy.nameError)
        return
      }
      onJoined(name)
    })
  }

  const renderPlay = () => {
    nearbyShelf = null
    const countSample = copy.shelfCount(0)
    const promptSample = copy.shelfPrompt(0)
    const keysText = promptSample.slice(0, promptSample.length - countSample.length)
    const actions = SHELF_PROMPT_ACTIONS.map(
      (item) =>
        `<button type="button" class="shelf-touch-button" data-shelf-action="${item.action}" aria-label="${item.ariaLabel}">${item.label}</button>`,
    ).join('')
    root.innerHTML = `
      <div class="hint">${copy.hint}</div>
      <div class="shelf-prompt" hidden>
        <span class="shelf-prompt-plate"><span class="shelf-prompt-keys">${keysText}</span><span class="shelf-prompt-count"></span></span>
        <span class="shelf-touch-actions">${actions}</span>
      </div>
      <form class="chat-bar" hidden>
        <input name="chat" maxlength="200" placeholder="${copy.chatPlaceholder}" />
        <button type="submit">${copy.send}</button>
      </form>
      <div class="panel" hidden></div>
    `
    root.querySelectorAll<HTMLButtonElement>('[data-shelf-action]').forEach((button) => {
      button.addEventListener('click', () => {
        const entry = SHELF_PROMPT_ACTIONS.find((item) => item.action === button.dataset.shelfAction)
        if (!entry) {
          return
        }
        runShelfAction(
          entry.action,
          { shelf: nearbyShelf, blocked: isPanelOpen() || isChatOpen() },
          { openShelf, newBook },
        )
      })
    })
  }

  const chatForm = () => root.querySelector('.chat-bar')
  const panel = () => root.querySelector('.panel')
  const shelfPrompt = () => root.querySelector('.shelf-prompt')
  const isChatOpen = () => {
    const chat = chatForm()
    return chat instanceof HTMLFormElement && !chat.hidden
  }
  const isPanelOpen = () => {
    const box = panel()
    return box instanceof HTMLElement && !box.hidden
  }
  const setChatVisible = (visible: boolean) => {
    const chat = chatForm()
    const hint = root.querySelector('.hint')
    if (chat instanceof HTMLFormElement) {
      chat.hidden = !visible
    }
    if (hint instanceof HTMLElement) {
      hint.hidden = visible
    }
  }

  const closePanels = () => {
    setChatVisible(false)
    const box = panel()
    if (box instanceof HTMLElement) {
      box.hidden = true
      box.classList.remove('panel-editor')
    }
    state.shelfId = null
  }

  const spine = (book: BookSummary, tilt: number) => {
    const width = bookWidth(book.id, book.chars)
    const footprint = bookFootprint(width, tilt)
    const lean = tilt < 0 ? 'lean-left' : tilt > 0 ? 'lean-right' : ''
    const title = escapeHtml(book.title)
    return `
      <div class="spine-slot" style="width:${footprint.slotWidth}px">
        <button class="spine ${lean} pattern-${bookPattern(book.id)}" data-read="${book.id}" style="--spine:${bookColor(book.id)};width:${width}px;margin-left:${footprint.offsetX}px;transform:rotate(${tilt}deg)">
          <i class="spine-pages"></i>
          <span class="spine-title">${title}</span>
          <span class="spine-tip">${title}</span>
        </button>
      </div>
    `
  }

  const shelfPlants = (rowIndex: number) => {
    const vine = rowIndex % 2 === 0 ? '<i class="shelf-plant vine"></i>' : ''
    return `<i class="shelf-plant pot"></i><i class="shelf-plant moss"></i>${vine}`
  }

  const showShelf = (shelfId: string, books: BookSummary[], height: number) => {
    state.shelfId = shelfId
    state.books = books
    const box = panel()
    if (!(box instanceof HTMLElement)) {
      return
    }
    if (books.length === 0) {
      box.hidden = true
      toast(copy.emptyShelf)
      return
    }
    box.hidden = false
    box.classList.remove('panel-editor')
    const rows = shelfRowCount(height)
    const perRow = SHELF_BOOKS_PER_ROW
    const rowHtml = Array.from({ length: rows }, (_, rowIndex) => {
      const items = books.slice(rowIndex * perRow, rowIndex * perRow + perRow)
      const plants = shelfPlants(rowIndex)
      if (items.length === 0) {
        return `<div class="shelf-row">${plants}</div>`
      }
      const tilts = layoutRowTilts(items.map((book) => ({ id: book.id, width: bookWidth(book.id, book.chars) })))
      return `<div class="shelf-row">${plants}${items.map((book, index) => spine(book, tilts[index] ?? 0)).join('')}</div>`
    }).join('')
    box.innerHTML = `
      <div class="shelf-case">
        <h2 tabindex="-1">${copy.shelfTitle}</h2>
        ${rowHtml}
        <p class="lock-note">${copy.locked}</p>
      </div>
    `
    const heading = box.querySelector('h2')
    if (heading instanceof HTMLElement) {
      heading.focus({ preventScroll: true })
    }
    box.querySelectorAll('[data-read]').forEach((button) => {
      button.addEventListener('click', () => {
        const bookId = button.getAttribute('data-read')
        if (bookId && state.shelfId) {
          net.send({ type: 'bookGet', shelfId: state.shelfId, bookId })
        }
      })
    })
  }

  const showBook = (message: Extract<ServerMessage, { type: 'book' }>) => {
    const box = panel()
    if (!(box instanceof HTMLElement)) {
      return
    }
    box.hidden = false
    box.classList.remove('panel-editor')
    box.innerHTML = `
      <div class="reader">
        <h2>${escapeHtml(message.title)}</h2>
        <p>${escapeHtml(message.authorName)}</p>
        <div class="preview">${renderMarkdown(message.markdown)}</div>
        <p class="lock-note">${copy.locked}</p>
      </div>
    `
  }

  const showEditor = () => {
    const box = panel()
    if (!(box instanceof HTMLElement) || !state.shelfId) {
      return
    }
    box.hidden = false
    box.classList.add('panel-editor')
    box.innerHTML = `
      <div class="editor">
        <input name="title" maxlength="80" placeholder="${copy.bookTitle}" />
        <textarea name="markdown" placeholder="${copy.bookBody}"></textarea>
        <div class="shelf-actions">
          <button data-save="1">${copy.sign}</button>
        </div>
      </div>
    `
    const titleInput = box.querySelector('input[name="title"]')
    const body = box.querySelector('textarea')
    box.querySelector('[data-save]')?.addEventListener('click', () => {
      if (!(titleInput instanceof HTMLInputElement) || !(body instanceof HTMLTextAreaElement) || !state.shelfId) {
        return
      }
      if (!titleInput.value.trim()) {
        toast(copy.untitled)
        return
      }
      net.send({
        type: 'bookSave',
        shelfId: state.shelfId,
        bookId: null,
        title: titleInput.value,
        markdown: body.value,
      })
    })
    if (titleInput instanceof HTMLInputElement) {
      titleInput.focus()
    }
  }

  const openShelf = (shelf: ShelfRecord) => {
    if ((state.shelfBooks[shelf.id] ?? 0) === 0) {
      toast(copy.emptyShelf)
      return
    }
    net.send({ type: 'shelfOpen', shelfId: shelf.id })
  }

  const newBook = (shelf: ShelfRecord) => {
    state.shelfId = shelf.id
    showEditor()
  }

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closePanels()
    }
    if (event.key.toLowerCase() === 'f') {
      const box = panel()
      if (box instanceof HTMLElement && !box.hidden && !isTyping(event)) {
        event.preventDefault()
        event.stopImmediatePropagation()
        closePanels()
      }
    }
    if (event.key.toLowerCase() === 'n') {
      const box = panel()
      if (box instanceof HTMLElement && !box.hidden && state.shelfId && !isTyping(event)) {
        event.preventDefault()
        showEditor()
      }
    }
    if (event.key === 'Enter') {
      const chat = chatForm()
      if (chat instanceof HTMLFormElement && chat.hidden && !isTyping(event) && !isInteractive(event)) {
        event.preventDefault()
        setChatVisible(true)
        chat.querySelector('input')?.focus()
      }
    }
  })

  renderGate()

  return {
    enterWorld: () => {
      renderPlay()
      const chat = chatForm()
      chat?.addEventListener('submit', (event) => {
        event.preventDefault()
        if (!(chat instanceof HTMLFormElement)) {
          return
        }
        const input = chat.querySelector('input')
        const text = input?.value ?? ''
        if (text.trim()) {
          net.send({ type: 'chat', text })
        }
        if (input) {
          input.value = ''
        }
        setChatVisible(false)
      })
    },
    onServer: (message: ServerMessage) => {
      if (message.type === 'error') {
        toast(message.message)
      }
      if (message.type === 'welcome') {
        state.shelfBooks = { ...message.shelfBooks }
      }
      if (message.type === 'shelfBooks') {
        state.shelfBooks[message.shelfId] = message.count
      }
      if (message.type === 'shelf') {
        state.shelfBooks[message.shelfId] = message.books.length
        showShelf(message.shelfId, message.books, message.height)
      }
      if (message.type === 'book') {
        showBook(message)
      }
    },
    openShelf,
    newBook,
    setShelfPrompt: (shelf: ShelfRecord | null) => {
      const prompt = shelfPrompt()
      if (prompt instanceof HTMLElement) {
        const box = panel()
        const panelOpen = box instanceof HTMLElement && !box.hidden
        const visible = Boolean(shelf) && !panelOpen
        nearbyShelf = visible ? shelf : null
        const wasHidden = prompt.hidden
        prompt.hidden = !visible
        if (!visible || !shelf) {
          prompt.classList.remove('pop-in')
          return
        }
        const countNode = prompt.querySelector('.shelf-prompt-count')
        const text = copy.shelfCount(state.shelfBooks[shelf.id] ?? 0)
        const changed = !(countNode instanceof HTMLElement) || countNode.textContent !== text
        if (countNode instanceof HTMLElement) {
          countNode.textContent = text
        }
        if (wasHidden || changed) {
          prompt.classList.remove('pop-in')
          void prompt.offsetWidth
          prompt.classList.add('pop-in')
        }
      }
    },
    isChatOpen,
    isPanelOpen,
    toast,
  }
}

const isTyping = (event: KeyboardEvent) => {
  const target = event.target
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
}

const isInteractive = (event: KeyboardEvent) => {
  const target = event.target
  return target instanceof Element && target.closest('button, a[href], select, input, textarea, [role="button"]') !== null
}

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
