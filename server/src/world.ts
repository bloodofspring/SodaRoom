import { randomUUID } from 'node:crypto'
import type { WebSocket } from 'ws'
import {
  BOOK_SAVE_COOLDOWN_MS,
  CHAT_COOLDOWN_MS,
  PLAYER_SPEED,
  TICK_MS,
  TILE_SIZE,
  EDGE_SAFE_TILES,
  EDGE_WARP_TILES,
  canOccupy,
  edgeDistanceTiles,
  findPath,
  isNearShelf,
  isWalkableTile,
  nearestReachableStandTile,
  pickSpawnTile,
  parseClientMessage,
  parseJsonMessage,
  shelfCapacity,
  shelfHeight,
  tileAt,
  tileCenter,
  tryMove,
  worldToTile,
  type ClientMessage,
  type PlayerSnapshot,
  type ServerMessage,
} from '@sodoroom/shared'
import type { BooksStore } from './books-store.ts'
import type { LoadedMap } from './map-store.ts'

type Player = {
  id: string
  name: string
  browserId: string
  x: number
  y: number
  dx: number
  dy: number
  path: Array<{ tx: number; ty: number }>
  lastChatAt: number
  lastBookSaveAt: number
  socket: WebSocket
}

const send = (socket: WebSocket, message: ServerMessage) => {
  if (socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(message))
  }
}

export class World {
  private readonly players = new Map<string, Player>()
  private timer: NodeJS.Timeout | null = null

  private readonly warpTiles: Array<{ tx: number; ty: number }> = []

  constructor(
    private readonly map: LoadedMap,
    private readonly books: BooksStore,
  ) {
    for (let ty = 1; ty < this.map.grid.height - 1; ty += 1) {
      for (let tx = 1; tx < this.map.grid.width - 1; tx += 1) {
        if (!isWalkableTile(tileAt(this.map.grid, tx, ty))) {
          continue
        }
        if (
          edgeDistanceTiles(
            tileCenter(tx),
            tileCenter(ty),
            this.map.grid.width,
            this.map.grid.height,
          ) < EDGE_SAFE_TILES
        ) {
          continue
        }
        this.warpTiles.push({ tx, ty })
      }
    }
  }

  start() {
    this.timer = setInterval(() => this.tick(), TICK_MS)
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  attach(socket: WebSocket) {
    let playerId: string | null = null

    socket.on('message', (raw) => {
      const text = typeof raw === 'string' ? raw : raw.toString()
      const parsed = parseClientMessage(parseJsonMessage(text))
      if (!parsed) {
        send(socket, { type: 'error', code: 'bad_message', message: 'Некорректное сообщение' })
        return
      }
      if (parsed.type === 'join') {
        if (playerId) {
          return
        }
        playerId = this.join(socket, parsed)
        return
      }
      if (!playerId) {
        send(socket, { type: 'error', code: 'not_joined', message: 'Сначала войдите на карту' })
        return
      }
      this.handle(playerId, parsed)
    })

    socket.on('close', () => {
      if (playerId) {
        this.leave(playerId)
      }
    })
  }

  snapshot(): PlayerSnapshot[] {
    return [...this.players.values()].map((player) => ({
      id: player.id,
      name: player.name,
      x: player.x,
      y: player.y,
    }))
  }

  private join(socket: WebSocket, message: Extract<ClientMessage, { type: 'join' }>) {
    const id = randomUUID()
    const spawn = pickSpawnTile(
      this.map.grid,
      [...this.players.values()].map((player) => ({ x: player.x, y: player.y })),
    )
    const x = tileCenter(spawn.tx)
    const y = tileCenter(spawn.ty)
    const player: Player = {
      id,
      name: message.name,
      browserId: message.browserId,
      x,
      y,
      dx: 0,
      dy: 0,
      path: [],
      lastChatAt: 0,
      lastBookSaveAt: 0,
      socket,
    }
    this.players.set(id, player)
    send(socket, {
      type: 'welcome',
      playerId: id,
      x,
      y,
      map: {
        width: this.map.manifest.width,
        height: this.map.manifest.height,
        tileSize: this.map.manifest.tileSize,
        chunkSize: this.map.manifest.chunkSize,
        seed: this.map.manifest.seed,
      },
      shelfBooks: this.books.counts(),
    })
    send(socket, { type: 'snapshot', players: this.snapshot() })
    this.broadcastExcept(id, {
      type: 'playerJoin',
      player: { id, name: player.name, x, y },
    })
    return id
  }

  private leave(playerId: string) {
    if (!this.players.delete(playerId)) {
      return
    }
    this.broadcast({ type: 'playerLeave', playerId })
  }

  private handle(playerId: string, message: ClientMessage) {
    const player = this.players.get(playerId)
    if (!player) {
      return
    }
    switch (message.type) {
      case 'move':
        player.dx = message.dx
        player.dy = message.dy
        player.path = []
        return
      case 'moveTo':
        this.setPath(player, message.tx, message.ty)
        return
      case 'chat':
        this.chat(player, message.text)
        return
      case 'shelfOpen':
        this.openShelf(player, message.shelfId)
        return
      case 'bookGet':
        this.getBook(player, message.shelfId, message.bookId)
        return
      case 'bookSave':
        this.saveBook(player, message)
        return
      default:
        return
    }
  }

  private setPath(player: Player, tx: number, ty: number) {
    const startTx = worldToTile(player.x)
    const startTy = worldToTile(player.y)
    const stand = nearestReachableStandTile(this.map.grid, startTx, startTy, tx, ty)
    if (!stand) {
      player.path = []
      player.dx = 0
      player.dy = 0
      return
    }
    const path = findPath(this.map.grid, startTx, startTy, stand.tx, stand.ty)
    player.path = path.slice(1)
    player.dx = 0
    player.dy = 0
  }

  private chat(player: Player, text: string) {
    const now = Date.now()
    if (now - player.lastChatAt < CHAT_COOLDOWN_MS) {
      send(player.socket, { type: 'error', code: 'rate_limited', message: 'Слишком часто' })
      return
    }
    player.lastChatAt = now
    this.broadcast({
      type: 'chat',
      playerId: player.id,
      text,
      x: player.x,
      y: player.y,
    })
  }

  private requireShelf(player: Player, shelfId: string) {
    const shelf = this.map.shelfById.get(shelfId)
    if (!shelf) {
      send(player.socket, { type: 'error', code: 'no_shelf', message: 'Полка не найдена' })
      return null
    }
    if (!isNearShelf(player.x, player.y, shelf)) {
      send(player.socket, { type: 'error', code: 'too_far', message: 'Подойдите ближе к полке' })
      return null
    }
    return shelf
  }

  private openShelf(player: Player, shelfId: string) {
    const shelf = this.requireShelf(player, shelfId)
    if (!shelf) {
      return
    }
    send(player.socket, {
      type: 'shelf',
      shelfId,
      books: this.books.listByShelf(shelfId, player.browserId),
      height: shelfHeight(shelf),
    })
  }

  private getBook(player: Player, shelfId: string, bookId: string) {
    if (!this.requireShelf(player, shelfId)) {
      return
    }
    const book = this.books.get(bookId)
    if (!book || book.shelf_id !== shelfId) {
      send(player.socket, { type: 'error', code: 'no_book', message: 'Книга не найдена' })
      return
    }
    send(player.socket, {
      type: 'book',
      id: book.id,
      shelfId: book.shelf_id,
      title: book.title,
      markdown: book.markdown,
      authorName: book.author_name,
      updatedAt: book.updated_at,
      canEdit: false,
    })
  }

  private saveBook(
    player: Player,
    message: Extract<ClientMessage, { type: 'bookSave' }>,
  ) {
    const now = Date.now()
    if (now - player.lastBookSaveAt < BOOK_SAVE_COOLDOWN_MS) {
      send(player.socket, { type: 'error', code: 'rate_limited', message: 'Слишком часто' })
      return
    }
    const shelf = this.requireShelf(player, message.shelfId)
    if (!shelf) {
      return
    }
    if (!message.title) {
      send(player.socket, {
        type: 'error',
        code: 'untitled',
        message: 'Нельзя создать безымянную книгу',
      })
      return
    }
    if (this.books.listByShelf(shelf.id, player.browserId).length >= shelfCapacity(shelfHeight(shelf))) {
      send(player.socket, { type: 'error', code: 'full', message: 'Полка заполнена' })
      return
    }
    const result = this.books.save({
      shelfId: message.shelfId,
      bookId: message.bookId,
      browserId: player.browserId,
      authorName: player.name,
      title: message.title,
      markdown: message.markdown,
    })
    if ('error' in result) {
      send(player.socket, {
        type: 'error',
        code: result.error,
        message:
          result.error === 'locked'
            ? 'После подписания книгу нельзя править'
            : 'Нельзя сохранить книгу',
      })
      return
    }
    player.lastBookSaveAt = now
    send(player.socket, {
      type: 'book',
      id: result.id,
      shelfId: result.shelf_id,
      title: result.title,
      markdown: result.markdown,
      authorName: result.author_name,
      updatedAt: result.updated_at,
      canEdit: false,
    })
    this.openShelf(player, message.shelfId)
    this.broadcast({
      type: 'shelfBooks',
      shelfId: message.shelfId,
      count: this.books.countShelf(message.shelfId),
    })
  }

  private tick() {
    const step = (PLAYER_SPEED * TICK_MS) / 1000
    for (const player of this.players.values()) {
      if (player.path.length > 0) {
        const next = player.path[0]
        if (!next) {
          continue
        }
        const targetX = tileCenter(next.tx)
        const targetY = tileCenter(next.ty)
        const dx = targetX - player.x
        const dy = targetY - player.y
        const dist = Math.hypot(dx, dy)
        if (dist <= step) {
          if (canOccupy(this.map.grid, targetX, targetY)) {
            player.x = targetX
            player.y = targetY
          }
          player.path.shift()
        } else {
          const moved = tryMove(
            this.map.grid,
            player.x,
            player.y,
            (dx / dist) * step,
            (dy / dist) * step,
          )
          player.x = moved.x
          player.y = moved.y
        }
        continue
      }

      if (player.dx === 0 && player.dy === 0) {
        continue
      }
      const length = Math.hypot(player.dx, player.dy) || 1
      const moved = tryMove(
        this.map.grid,
        player.x,
        player.y,
        (player.dx / length) * step,
        (player.dy / length) * step,
      )
      player.x = moved.x
      player.y = moved.y
    }
    for (const player of this.players.values()) {
      this.warpIfAtEdge(player)
    }
    this.broadcast({ type: 'snapshot', players: this.snapshot() })
  }

  private warpIfAtEdge(player: Player) {
    const dist = edgeDistanceTiles(
      player.x,
      player.y,
      this.map.grid.width,
      this.map.grid.height,
    )
    if (dist > EDGE_WARP_TILES || this.warpTiles.length === 0) {
      return
    }
    const tile = this.warpTiles[Math.floor(Math.random() * this.warpTiles.length)]
    if (!tile) {
      return
    }
    player.x = tileCenter(tile.tx)
    player.y = tileCenter(tile.ty)
    player.path = []
    player.dx = 0
    player.dy = 0
  }

  private broadcast(message: ServerMessage) {
    for (const player of this.players.values()) {
      send(player.socket, message)
    }
  }

  private broadcastExcept(playerId: string, message: ServerMessage) {
    for (const player of this.players.values()) {
      if (player.id !== playerId) {
        send(player.socket, message)
      }
    }
  }
}

export const spawnPixel = (tx: number, ty: number) => ({
  x: tx * TILE_SIZE + TILE_SIZE / 2,
  y: ty * TILE_SIZE + TILE_SIZE / 2,
})
