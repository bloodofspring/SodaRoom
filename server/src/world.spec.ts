import { EventEmitter } from 'node:events'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { WebSocket } from 'ws'
import {
  TICK_MS,
  BOOK_SAVE_COOLDOWN_MS,
  EDGE_SAFE_TILES,
  EDGE_WARP_TILES,
  TILE_FLOOR,
  TILE_WALL,
  edgeDistanceTiles,
  findPath,
  isNearShelf,
  isWalkableTile,
  nearestApproachTile,
  tileAt,
  tileCenter,
  worldToTile,
  type ServerMessage,
} from '@sodoroom/shared'
import { openBooksStore, type BooksStore } from './books-store.ts'
import { loadMap, type LoadedMap } from './map-store.ts'
import { World } from './world.ts'

const browserA = '550e8400-e29b-41d4-a716-446655440000'
const browserB = '550e8400-e29b-41d4-a716-446655440001'

class FakeSocket extends EventEmitter {
  readyState = 1
  readonly OPEN = 1
  readonly sent: ServerMessage[] = []

  send(data: string) {
    this.sent.push(JSON.parse(data) as ServerMessage)
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const lastOf = <T extends ServerMessage['type']>(socket: FakeSocket, type: T) =>
  [...socket.sent].reverse().find((message) => message.type === type) as
    | Extract<ServerMessage, { type: T }>
    | undefined

const join = (socket: FakeSocket, name: string, browserId: string) => {
  socket.emit(
    'message',
    JSON.stringify({ type: 'join', name, browserId }),
  )
}

describe('world', () => {
  let map: LoadedMap
  let books: BooksStore
  let world: World

  const boot = async () => {
    map = await loadMap()
    const dir = mkdtempSync(path.join(tmpdir(), 'sodoroom-world-'))
    books = openBooksStore(path.join(dir, 'test.sqlite'))
    world = new World(map, books)
    world.start()
  }

  afterEach(() => {
    world?.stop()
    books?.close()
  })

  it('joins and greets the new player', async () => {
    await boot()
    const socket = new FakeSocket()
    world.attach(socket as unknown as WebSocket)
    join(socket, 'Ada', browserA)
    const welcome = lastOf(socket, 'welcome')
    expect(welcome?.playerId).toBeTruthy()
    expect(welcome?.shelfBooks).toEqual(expect.any(Object))
    expect(welcome?.x).toBe(tileCenter(map.manifest.spawnTx))
    expect(lastOf(socket, 'snapshot')?.players).toHaveLength(1)
  })

  it('rejects walking into a wall', async () => {
    await boot()
    const socket = new FakeSocket()
    world.attach(socket as unknown as WebSocket)
    join(socket, 'Ada', browserA)
    const start = lastOf(socket, 'welcome')
    expect(start).toBeTruthy()
    if (!start) {
      return
    }

    let stand: { tx: number; ty: number; dx: number; dy: number } | null = null
    let standPath = Number.POSITIVE_INFINITY
    const spawnTx = map.manifest.spawnTx
    const spawnTy = map.manifest.spawnTy
    for (let radius = 0; radius < 24; radius += 1) {
      for (let ty = spawnTy - radius; ty <= spawnTy + radius; ty += 1) {
        for (let tx = spawnTx - radius; tx <= spawnTx + radius; tx += 1) {
          if ((map.grid.tiles[ty * map.grid.width + tx] ?? TILE_WALL) !== TILE_FLOOR) {
            continue
          }
          if ((map.grid.tiles[ty * map.grid.width + tx + 1] ?? TILE_WALL) !== TILE_WALL) {
            continue
          }
          const path = findPath(map.grid, spawnTx, spawnTy, tx, ty)
          if (path.length === 0 || path.length >= standPath) {
            continue
          }
          stand = { tx, ty, dx: 1, dy: 0 }
          standPath = path.length
        }
      }
    }
    expect(stand).toBeTruthy()
    if (!stand) {
      return
    }

    socket.emit('message', JSON.stringify({ type: 'moveTo', tx: stand.tx, ty: stand.ty }))
    const deadline = Date.now() + 20_000
    while (Date.now() < deadline) {
      const self = lastOf(socket, 'snapshot')?.players.find((player) => player.id === start.playerId)
      if (self && worldToTile(self.x) === stand.tx && worldToTile(self.y) === stand.ty) {
        break
      }
      await wait(TICK_MS)
    }

    const before = lastOf(socket, 'snapshot')?.players.find((player) => player.id === start.playerId)
    socket.emit('message', JSON.stringify({ type: 'move', dx: stand.dx, dy: stand.dy }))
    await wait(TICK_MS * 10)
    socket.emit('message', JSON.stringify({ type: 'move', dx: 0, dy: 0 }))
    const after = lastOf(socket, 'snapshot')?.players.find((player) => player.id === start.playerId)
    expect(worldToTile(after?.x ?? 0)).toBe(stand.tx)
    expect(worldToTile(after?.y ?? 0)).toBe(stand.ty)
    expect(before).toBeTruthy()
  })

  it('warps inland after reaching the map edge', async () => {
    await boot()
    const socket = new FakeSocket()
    world.attach(socket as unknown as WebSocket)
    join(socket, 'Ada', browserA)
    const start = lastOf(socket, 'welcome')
    expect(start).toBeTruthy()
    if (!start) {
      return
    }

    let edge: { tx: number; ty: number } | null = null
    let edgePath = Number.POSITIVE_INFINITY
    for (let ty = 1; ty < map.grid.height - 1; ty += 1) {
      for (let tx = 1; tx < map.grid.width - 1; tx += 1) {
        if (!isWalkableTile(tileAt(map.grid, tx, ty))) {
          continue
        }
        const dist = edgeDistanceTiles(
          tileCenter(tx),
          tileCenter(ty),
          map.grid.width,
          map.grid.height,
        )
        if (dist > EDGE_WARP_TILES) {
          continue
        }
        const path = findPath(
          map.grid,
          map.manifest.spawnTx,
          map.manifest.spawnTy,
          tx,
          ty,
        )
        if (path.length === 0 || path.length >= edgePath) {
          continue
        }
        edge = { tx, ty }
        edgePath = path.length
      }
    }
    expect(edge).toBeTruthy()
    if (!edge) {
      return
    }

    socket.emit('message', JSON.stringify({ type: 'moveTo', tx: edge.tx, ty: edge.ty }))
    const deadline = Date.now() + 25_000
    let warped = lastOf(socket, 'snapshot')?.players.find((player) => player.id === start.playerId)
    while (Date.now() < deadline) {
      warped = lastOf(socket, 'snapshot')?.players.find((player) => player.id === start.playerId)
      if (
        warped &&
        edgeDistanceTiles(warped.x, warped.y, map.grid.width, map.grid.height) >= EDGE_SAFE_TILES &&
        Math.hypot(warped.x - start.x, warped.y - start.y) > 64
      ) {
        break
      }
      await wait(TICK_MS)
    }
    expect(warped).toBeTruthy()
    expect(
      edgeDistanceTiles(warped?.x ?? 0, warped?.y ?? 0, map.grid.width, map.grid.height),
    ).toBeGreaterThanOrEqual(EDGE_SAFE_TILES)
  })

  it('moves diagonally when both axes are held', async () => {
    await boot()
    const socket = new FakeSocket()
    world.attach(socket as unknown as WebSocket)
    join(socket, 'Ada', browserA)
    const start = lastOf(socket, 'welcome')
    expect(start).toBeTruthy()
    if (!start) {
      return
    }

    socket.emit('message', JSON.stringify({ type: 'move', dx: 1, dy: 1 }))
    await wait(TICK_MS * 8)
    socket.emit('message', JSON.stringify({ type: 'move', dx: 0, dy: 0 }))
    const after = lastOf(socket, 'snapshot')?.players.find((player) => player.id === start.playerId)
    expect(after).toBeTruthy()
    expect((after?.x ?? start.x) !== start.x || (after?.y ?? start.y) !== start.y).toBe(true)
    expect(Math.abs((after?.x ?? start.x) - start.x)).toBeGreaterThan(0)
    expect(Math.abs((after?.y ?? start.y) - start.y)).toBeGreaterThan(0)
  })

  it('broadcasts chat payloads to other players', async () => {
    await boot()
    const ada = new FakeSocket()
    const bob = new FakeSocket()
    world.attach(ada as unknown as WebSocket)
    world.attach(bob as unknown as WebSocket)
    join(ada, 'Ada', browserA)
    join(bob, 'Bob', browserB)
    ada.emit('message', JSON.stringify({ type: 'chat', text: 'привет' }))
    const chat = lastOf(bob, 'chat')
    expect(chat?.text).toBe('привет')
    expect(chat?.playerId).toBe(lastOf(ada, 'welcome')?.playerId)
  })

  it('rejects opening a far shelf', async () => {
    await boot()
    const socket = new FakeSocket()
    world.attach(socket as unknown as WebSocket)
    join(socket, 'Ada', browserA)
    const welcome = lastOf(socket, 'welcome')
    const far = map.shelves.find(
      (shelf) => welcome && !isNearShelf(welcome.x, welcome.y, shelf),
    )
    expect(far).toBeTruthy()
    if (!far) {
      return
    }
    socket.emit('message', JSON.stringify({ type: 'shelfOpen', shelfId: far.id }))
    expect(lastOf(socket, 'error')?.code).toBe('too_far')
  })

  it('rejects editing a book owned by another browser', async () => {
    await boot()
    const ada = new FakeSocket()
    const bob = new FakeSocket()
    world.attach(ada as unknown as WebSocket)
    world.attach(bob as unknown as WebSocket)
    join(ada, 'Ada', browserA)
    join(bob, 'Bob', browserB)

    const spawnX = tileCenter(map.manifest.spawnTx)
    const spawnY = tileCenter(map.manifest.spawnTy)
    const ranked = [...map.shelves]
      .map((shelf) => ({
        shelf,
        dist: Math.hypot(shelf.tx - map.manifest.spawnTx, shelf.ty - map.manifest.spawnTy),
      }))
      .sort((left, right) => left.dist - right.dist)
      .slice(0, 24)
      .map(({ shelf }) => {
        const approach = nearestApproachTile(map.grid, shelf.tx, shelf.ty, spawnX, spawnY)
        const path = approach
          ? findPath(map.grid, map.manifest.spawnTx, map.manifest.spawnTy, approach.tx, approach.ty)
          : []
        return { shelf, approach, pathLen: path.length }
      })
      .filter((entry) => entry.approach && entry.pathLen > 0)
      .sort((left, right) => left.pathLen - right.pathLen)
    const nearest = ranked[0]
    const shelf = nearest?.shelf
    const approach = nearest?.approach
    expect(shelf).toBeTruthy()
    expect(approach).toBeTruthy()
    if (!shelf || !approach) {
      return
    }

    ada.emit('message', JSON.stringify({ type: 'moveTo', tx: approach.tx, ty: approach.ty }))
    bob.emit('message', JSON.stringify({ type: 'moveTo', tx: approach.tx, ty: approach.ty }))

    const deadline = Date.now() + 12_000
    while (Date.now() < deadline) {
      const adaPos = lastOf(ada, 'snapshot')?.players.find(
        (player) => player.id === lastOf(ada, 'welcome')?.playerId,
      )
      const bobPos = lastOf(bob, 'snapshot')?.players.find(
        (player) => player.id === lastOf(bob, 'welcome')?.playerId,
      )
      if (
        adaPos &&
        bobPos &&
        isNearShelf(adaPos.x, adaPos.y, shelf) &&
        isNearShelf(bobPos.x, bobPos.y, shelf)
      ) {
        break
      }
      await wait(TICK_MS)
    }

    ada.emit('message', JSON.stringify({ type: 'shelfOpen', shelfId: shelf.id }))
    expect(lastOf(ada, 'shelf')?.shelfId).toBe(shelf.id)
    ada.emit(
      'message',
      JSON.stringify({
        type: 'bookSave',
        shelfId: shelf.id,
        bookId: null,
        title: 'Note',
        markdown: 'Hello',
      }),
    )
    const saved = lastOf(ada, 'book')
    expect(saved?.title).toBe('Note')
    expect(lastOf(ada, 'shelfBooks')?.count).toBeGreaterThan(0)
    expect(lastOf(bob, 'shelfBooks')?.shelfId).toBe(shelf.id)
    if (!saved) {
      return
    }
    bob.emit(
      'message',
      JSON.stringify({
        type: 'bookSave',
        shelfId: shelf.id,
        bookId: saved.id,
        title: 'Hacked',
        markdown: 'No',
      }),
    )
    expect(lastOf(bob, 'error')?.code).toBe('locked')
    await wait(BOOK_SAVE_COOLDOWN_MS)
    ada.emit(
      'message',
      JSON.stringify({
        type: 'bookSave',
        shelfId: shelf.id,
        bookId: saved.id,
        title: 'Rewrite',
        markdown: 'Nope',
      }),
    )
    expect(lastOf(ada, 'error')?.code).toBe('locked')
  })
})
