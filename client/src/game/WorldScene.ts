import Phaser from 'phaser'
import {
  CAMERA_ZOOM,
  CHAT_BUBBLE_MS,
  TILE_BUSH,
  TILE_CARPET,
  TILE_FLOOR,
  TILE_FOREST,
  TILE_GRASS,
  TILE_SHELF,
  TILE_SIZE,
  TILE_TREE,
  TILE_WALL,
  shelfHeight,
  distanceTiles,
  isNearShelf,
  nearestApproachTile,
  tileAt,
  tileOffset,
  worldToTile,
  type PlayerSnapshot,
  type ServerMessage,
  type ShelfRecord,
} from '@sodoroom/shared'
import type { MapLoader } from '../map-loader.ts'
import type { Net } from '../net.ts'

type AvatarView = {
  body: Phaser.GameObjects.Image
  label: Phaser.GameObjects.Text
  bubble: Phaser.GameObjects.Text
  bubbleUntil: number
  x: number
  y: number
}

const CARPET_COLORS = ['#7a3040', '#2f4d6e', '#3f5a38', '#6a4a28', '#4a3a62']

const carpetColor = (tx: number, ty: number, tileAtWorld: (x: number, y: number) => number) => {
  let x = tx
  let y = ty
  while (tileAtWorld(x - 1, y) === TILE_CARPET) {
    x -= 1
  }
  while (tileAtWorld(x, y - 1) === TILE_CARPET) {
    y -= 1
  }
  return CARPET_COLORS[(x * 13 + y * 7) % CARPET_COLORS.length] ?? '#7a3040'
}

const paintMergedPatch = (
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  fill: string,
  same: { n: boolean; e: boolean; s: boolean; w: boolean },
  inset: number,
  accent?: string,
) => {
  const insetN = same.n ? 0 : inset
  const insetE = same.e ? 0 : inset
  const insetS = same.s ? 0 : inset
  const insetW = same.w ? 0 : inset
  ctx.fillStyle = fill
  ctx.fillRect(px + insetW, py + insetN, TILE_SIZE - insetW - insetE, TILE_SIZE - insetN - insetS)
  if (accent) {
    ctx.fillStyle = accent
    ctx.fillRect(px + 10, py + 12, 3, 3)
    ctx.fillRect(px + 18, py + 18, 2, 4)
  }
}

const paintTile = (
  ctx: CanvasRenderingContext2D,
  kind: number,
  px: number,
  py: number,
  forestGround: boolean,
  carpet: string,
  same: { n: boolean; e: boolean; s: boolean; w: boolean },
) => {
  const paintFloor = () => {
    ctx.fillStyle = '#6a5a4a'
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE)
    ctx.fillStyle = '#5d4e40'
    ctx.fillRect(px, py, TILE_SIZE, 1)
    ctx.fillRect(px, py, 1, TILE_SIZE)
  }
  const paintForest = () => {
    ctx.fillStyle = '#3d6b38'
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE)
    ctx.fillStyle = '#4a7d42'
    ctx.fillRect(px + 6, py + 8, 4, 4)
    ctx.fillRect(px + 20, py + 18, 5, 3)
  }
  if (kind === TILE_FLOOR) {
    paintFloor()
    return
  }
  if (kind === TILE_FOREST) {
    paintForest()
    return
  }
  if (kind === TILE_GRASS || (kind === TILE_BUSH && !forestGround)) {
    paintFloor()
    paintMergedPatch(
      ctx,
      px,
      py,
      kind === TILE_GRASS ? '#4d7a3c' : '#3f6e34',
      same,
      6,
      kind === TILE_GRASS ? '#6a9a4e' : '#5c8a42',
    )
    return
  }
  if (kind === TILE_BUSH) {
    paintForest()
    return
  }
  if (kind === TILE_CARPET) {
    paintFloor()
    paintMergedPatch(ctx, px, py, carpet, same, 2)
    return
  }
  if (kind === TILE_TREE) {
    if (forestGround) {
      paintForest()
    } else {
      paintFloor()
    }
    ctx.fillStyle = '#5a3a22'
    ctx.fillRect(px + 14, py + 22, 4, 8)
    return
  }
  if (kind === TILE_SHELF) {
    paintFloor()
    ctx.fillStyle = '#8a5a28'
    ctx.fillRect(px + 2, py + 24, 28, 6)
    return
  }
  ctx.fillStyle = '#2a2236'
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE)
  ctx.fillStyle = '#241c2e'
  ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4)
}

export class WorldScene extends Phaser.Scene {
  private mapLoader!: MapLoader
  private net!: Net
  private localId = ''
  private players = new Map<string, PlayerSnapshot>()
  private views = new Map<string, AvatarView>()
  private tiles = new Map<string, Phaser.GameObjects.Image>()
  private tall = new Map<string, Phaser.GameObjects.Image>()
  private pendingBubbles = new Map<string, { text: string; until: number }>()
  private arrows!: Phaser.GameObjects.Graphics
  private held = new Set<string>()
  private interactQueued = false
  private lastDir = { dx: 0, dy: 0 }
  private onShelf: ((shelf: ShelfRecord) => void) | null = null
  private onShelfPrompt: ((visible: boolean) => void) | null = null
  private chatOpen = false
  private panelOpen = false
  private pendingShelf: ShelfRecord | null = null
  private highlightedShelfKey: string | null = null
  private tallStamp = ''
  private readonly shelfByTile = new Map<string, ShelfRecord>()
  private readonly onKeyDown = (event: KeyboardEvent) => this.trackKey(event, true)
  private readonly onKeyUp = (event: KeyboardEvent) => this.trackKey(event, false)

  constructor() {
    super('world')
  }

  init(data: {
    mapLoader: MapLoader
    net: Net
    onShelf: (shelf: ShelfRecord) => void
    onShelfPrompt: (visible: boolean) => void
  }) {
    this.mapLoader = data.mapLoader
    this.net = data.net
    this.onShelf = data.onShelf
    this.onShelfPrompt = data.onShelfPrompt
  }

  create() {
    this.cameras.main.setBackgroundColor('#0c0a10')
    this.cameras.main.setZoom(CAMERA_ZOOM)
    this.createAvatarTextures()
    this.createPropTextures()
    this.arrows = this.add.graphics().setDepth(20)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', this.onKeyDown)
      window.removeEventListener('keyup', this.onKeyUp)
      this.onShelfPrompt?.(false)
    })

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.chatOpen || this.panelOpen) {
        return
      }
      const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
      const tx = worldToTile(world.x)
      const ty = worldToTile(world.y)
      const shelf = this.shelfAt(tx, ty)
      if (shelf) {
        this.approachOrOpen(shelf)
        return
      }
      this.pendingShelf = null
      this.net.send({ type: 'moveTo', tx, ty })
    })

    this.net.on((message) => this.onNet(message))
  }

  setChatOpen(open: boolean) {
    this.chatOpen = open
    if (open) {
      this.net.send({ type: 'move', dx: 0, dy: 0 })
    }
  }

  setPanelOpen(open: boolean) {
    this.panelOpen = open
  }

  update(_time: number, delta: number) {
    this.step(delta)
  }

  private step(delta: number) {
    if (!this.chatOpen && !this.panelOpen) {
      const dx =
        (this.held.has('arrowleft') || this.held.has('a') ? -1 : 0) +
        (this.held.has('arrowright') || this.held.has('d') ? 1 : 0)
      const dy =
        (this.held.has('arrowup') || this.held.has('w') ? -1 : 0) +
        (this.held.has('arrowdown') || this.held.has('s') ? 1 : 0)
      const next = {
        dx: dx === 0 ? 0 : dx > 0 ? 1 : -1,
        dy: dx !== 0 ? 0 : dy === 0 ? 0 : dy > 0 ? 1 : -1,
      }
      if (next.dx !== this.lastDir.dx || next.dy !== this.lastDir.dy) {
        this.lastDir = next
        this.pendingShelf = null
        this.net.send({ type: 'move', dx: next.dx, dy: next.dy })
      }
    }

    const local = this.players.get(this.localId)
    const nearby = local ? this.nearestShelf(local.x, local.y) : null
    this.onShelfPrompt?.(Boolean(nearby) && !this.chatOpen && !this.panelOpen)

    if (this.interactQueued) {
      this.interactQueued = false
      if (!this.panelOpen && nearby) {
        this.tryOpenShelf(nearby)
      }
    }

    this.redrawChunks()
    this.syncTallProps()
    this.highlightNearShelf(nearby)
    this.syncAvatars(delta)
    this.fadeTallProps()
    this.drawArrows()
    if (local) {
      this.cameras.main.centerOn(local.x, local.y)
      void this.mapLoader.ensureAround(worldToTile(local.x), worldToTile(local.y))
      if (this.pendingShelf && isNearShelf(local.x, local.y, this.pendingShelf)) {
        this.tryOpenShelf(this.pendingShelf)
        this.pendingShelf = null
      }
    }
  }

  private trackKey(event: KeyboardEvent, down: boolean) {
    const target = event.target
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      return
    }
    const key = event.key.toLowerCase()
    if (down) {
      this.held.add(key)
      const panel = document.querySelector('.panel')
      const panelOpen = panel instanceof HTMLElement && !panel.hidden
      if (key === 'f' && !panelOpen) {
        this.interactQueued = true
      }
      return
    }
    this.held.delete(key)
  }

  private onNet(message: ServerMessage) {
    if (message.type === 'welcome') {
      this.localId = message.playerId
      return
    }
    if (message.type === 'snapshot') {
      this.players = new Map(message.players.map((player) => [player.id, player]))
      return
    }
    if (message.type === 'playerJoin') {
      this.players.set(message.player.id, message.player)
      return
    }
    if (message.type === 'playerLeave') {
      this.players.delete(message.playerId)
      this.destroyView(message.playerId)
      return
    }
    if (message.type === 'chat') {
      this.pendingBubbles.set(message.playerId, {
        text: message.text,
        until: this.time.now + CHAT_BUBBLE_MS,
      })
    }
  }

  private createAvatarTextures() {
    for (const [key, fill] of [
      ['avatar-local', '#d8c48a'],
      ['avatar-remote', '#7aa2d6'],
    ] as const) {
      for (const frame of [0, 1]) {
        const textureKey = `${key}-${frame}`
        if (this.textures.exists(textureKey)) {
          continue
        }
        const canvas = document.createElement('canvas')
        canvas.width = TILE_SIZE
        canvas.height = TILE_SIZE
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          continue
        }
        ctx.fillStyle = fill
        const squash = frame === 0 ? 0 : 2
        ctx.fillRect(6, 8 + squash, 20, 20 - squash)
        ctx.fillStyle = '#1a1420'
        ctx.fillRect(10, 14 + squash, 4, 4)
        ctx.fillRect(18, 14 + squash, 4, 4)
        this.textures.addCanvas(textureKey, canvas)
      }
    }
  }

  private chunkTextureKey(cx: number, cy: number) {
    return `chunk-${cx},${cy}`
  }

  private redrawChunks() {
    const live = new Set<string>()
    const size = this.mapLoader.manifest?.chunkSize ?? 32
    for (const chunk of this.mapLoader.chunks.values()) {
      const key = `${chunk.cx},${chunk.cy}`
      live.add(key)
      if (this.tiles.has(key)) {
        continue
      }
      const textureKey = this.chunkTextureKey(chunk.cx, chunk.cy)
      if (!this.textures.exists(textureKey)) {
        const canvas = document.createElement('canvas')
        canvas.width = size * TILE_SIZE
        canvas.height = size * TILE_SIZE
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          continue
        }
        for (let ly = 0; ly < size; ly += 1) {
          for (let lx = 0; lx < size; lx += 1) {
            const kind = chunk.tiles[tileOffset(lx, ly, size)] ?? TILE_WALL
            const tx = chunk.cx * size + lx
            const ty = chunk.cy * size + ly
            const grid = this.mapLoader.grid
            const neighbor = (nx: number, ny: number) =>
              grid ? tileAt(grid, nx, ny) : TILE_WALL
            const forestGround =
              kind === TILE_FOREST ||
              neighbor(tx + 1, ty) === TILE_FOREST ||
              neighbor(tx - 1, ty) === TILE_FOREST ||
              neighbor(tx, ty + 1) === TILE_FOREST ||
              neighbor(tx, ty - 1) === TILE_FOREST
            const same = {
              n: neighbor(tx, ty - 1) === kind,
              e: neighbor(tx + 1, ty) === kind,
              s: neighbor(tx, ty + 1) === kind,
              w: neighbor(tx - 1, ty) === kind,
            }
            paintTile(
              ctx,
              kind,
              lx * TILE_SIZE,
              ly * TILE_SIZE,
              forestGround,
              kind === TILE_CARPET ? carpetColor(tx, ty, neighbor) : '',
              same,
            )
          }
        }
        this.textures.addCanvas(textureKey, canvas)
      }
      const image = this.add
        .image(chunk.cx * size * TILE_SIZE, chunk.cy * size * TILE_SIZE, textureKey)
        .setOrigin(0, 0)
        .setDepth(0)
      this.tiles.set(key, image)
    }
    for (const [key, image] of this.tiles) {
      if (!live.has(key)) {
        image.destroy()
        this.tiles.delete(key)
      }
    }
  }

  private createPropTextures() {
    const make = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
      if (this.textures.exists(key)) {
        return
      }
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        return
      }
      draw(ctx)
      this.textures.addCanvas(key, canvas)
    }
    make('prop-tree', 32, 72, (ctx) => {
      ctx.fillStyle = '#5a3a22'
      ctx.fillRect(14, 44, 4, 28)
      ctx.fillStyle = '#1f3d1c'
      ctx.fillRect(4, 4, 24, 44)
      ctx.fillStyle = '#2f6a2a'
      ctx.fillRect(8, 12, 16, 28)
    })
    make('prop-bush', 32, 24, (ctx) => {
      ctx.fillStyle = '#2f6a32'
      ctx.fillRect(4, 8, 24, 14)
      ctx.fillStyle = '#4c8a3e'
      ctx.fillRect(8, 4, 16, 12)
    })
    for (let height = 1; height <= 4; height += 1) {
      make(`prop-shelf-${height}`, 32, 20 + height * 16, (ctx) => {
        ctx.fillStyle = '#6a4420'
        ctx.fillRect(2, 0, 28, 20 + height * 16)
        ctx.fillStyle = '#d4a054'
        for (let row = 0; row < height * 2; row += 1) {
          ctx.fillRect(6, 4 + row * 8, 20, 4)
        }
      })
    }
  }

  private syncTallProps() {
    const stamp = [...this.mapLoader.chunks.keys()].sort().join('|')
    if (stamp === this.tallStamp) {
      return
    }
    this.tallStamp = stamp
    const live = new Set<string>()
    const size = this.mapLoader.manifest?.chunkSize ?? 32
    for (const chunk of this.mapLoader.chunks.values()) {
      for (let ly = 0; ly < size; ly += 1) {
        for (let lx = 0; lx < size; lx += 1) {
          const kind = chunk.tiles[tileOffset(lx, ly, size)] ?? TILE_WALL
          const tx = chunk.cx * size + lx
          const ty = chunk.cy * size + ly
          let texture = ''
          if (kind === TILE_TREE) {
            texture = 'prop-tree'
          } else if (kind === TILE_BUSH) {
            const grid = this.mapLoader.grid
            const forestBush =
              grid &&
              (tileAt(grid, tx + 1, ty) === TILE_FOREST ||
                tileAt(grid, tx - 1, ty) === TILE_FOREST ||
                tileAt(grid, tx, ty + 1) === TILE_FOREST ||
                tileAt(grid, tx, ty - 1) === TILE_FOREST)
            texture = forestBush ? 'prop-bush' : ''
          } else if (kind === TILE_SHELF) {
            const shelf = this.shelfAt(tx, ty)
            texture = `prop-shelf-${shelfHeight(shelf ?? { height: 1 })}`
          }
          if (!texture) {
            continue
          }
          const key = `${tx},${ty}`
          live.add(key)
          if (this.tall.has(key)) {
            continue
          }
          const image = this.add
            .image(tx * TILE_SIZE + TILE_SIZE / 2, ty * TILE_SIZE + TILE_SIZE, texture)
            .setOrigin(0.5, 1)
            .setDepth(ty * TILE_SIZE + TILE_SIZE)
          this.tall.set(key, image)
        }
      }
    }
    for (const [key, image] of this.tall) {
      if (!live.has(key)) {
        image.destroy()
        this.tall.delete(key)
      }
    }
  }

  private highlightNearShelf(shelf: ShelfRecord | null) {
    const nextKey = shelf ? `${shelf.tx},${shelf.ty}` : null
    if (this.highlightedShelfKey && this.highlightedShelfKey !== nextKey) {
      this.tall.get(this.highlightedShelfKey)?.clearTint()
    }
    if (nextKey) {
      this.tall.get(nextKey)?.setTint(0xf0c56a)
    }
    this.highlightedShelfKey = nextKey
  }

  private fadeTallProps() {
    const local = this.players.get(this.localId)
    if (!local) {
      return
    }
    for (const [key, image] of this.tall) {
      if (image.texture.key === 'prop-bush') {
        image.setAlpha(1)
        continue
      }
      const [txRaw, tyRaw] = key.split(',')
      const tx = Number(txRaw)
      const ty = Number(tyRaw)
      const baseY = ty * TILE_SIZE + TILE_SIZE
      const behind =
        local.y < baseY - 2 &&
        local.y > baseY - image.height - 4 &&
        Math.abs(local.x - (tx * TILE_SIZE + TILE_SIZE / 2)) < TILE_SIZE
      image.setAlpha(behind ? 0.4 : 1)
    }
  }

  private syncAvatars(delta: number) {
    const now = this.time.now
    const camera = this.cameras.main
    const frame = Math.floor(now / 280) % 2
    const follow = 1 - Math.exp(-delta / 80)
    for (const player of this.players.values()) {
      let view = this.views.get(player.id)
      const local = player.id === this.localId
      if (!view) {
        view = {
          body: this.add
            .image(player.x, player.y, `${local ? 'avatar-local' : 'avatar-remote'}-${frame}`)
            .setDepth(5),
          label: this.add
            .text(player.x, player.y - 22, player.name, {
              fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
              fontSize: '16px',
              color: '#fff8ea',
              stroke: '#1a1420',
              strokeThickness: 4,
              resolution: 2,
            })
            .setOrigin(0.5, 1)
            .setDepth(6),
          bubble: this.add
            .text(player.x, player.y - 44, '', {
              fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
              fontSize: '16px',
              color: '#1a1420',
              backgroundColor: '#f4efe4',
              padding: { x: 8, y: 5 },
              resolution: 2,
              wordWrap: { width: 220 },
            })
            .setOrigin(0.5, 1)
            .setDepth(7),
          bubbleUntil: 0,
          x: player.x,
          y: player.y,
        }
        this.views.set(player.id, view)
      }
      const pending = this.pendingBubbles.get(player.id)
      if (pending) {
        view.bubble.setText(pending.text)
        view.bubbleUntil = pending.until
        this.pendingBubbles.delete(player.id)
      }
      if (local) {
        view.x = player.x
        view.y = player.y
      } else {
        view.x += (player.x - view.x) * follow
        view.y += (player.y - view.y) * follow
      }
      view.body.setTexture(`${local ? 'avatar-local' : 'avatar-remote'}-${frame}`)
      view.body.setPosition(view.x, view.y)
      view.body.setDepth(view.y)
      view.label.setPosition(view.x, view.y - 22)
      view.label.setDepth(view.y + 1)
      view.bubble.setPosition(view.x, view.y - 44)
      view.bubble.setDepth(view.y + 2)
      const onScreen = camera.worldView.contains(view.x, view.y)
      const showBubble = view.bubbleUntil > now && onScreen && view.bubble.text.length > 0
      view.bubble.setVisible(showBubble)
    }
    for (const id of [...this.views.keys()]) {
      if (!this.players.has(id)) {
        this.destroyView(id)
      }
    }
  }

  private drawArrows() {
    this.arrows.clear()
    const local = this.players.get(this.localId)
    if (!local) {
      return
    }
    const cam = this.cameras.main
    const view = cam.worldView
    const margin = 18 / cam.zoom
    const size = 8 / cam.zoom
    const tumble = this.time.now / 180
    const squash = Math.cos(tumble)
    for (const player of this.players.values()) {
      if (player.id === this.localId) {
        continue
      }
      const remote = this.views.get(player.id)
      const px = remote?.x ?? player.x
      const py = remote?.y ?? player.y
      if (view.contains(px, py)) {
        continue
      }
      const angle = Math.atan2(py - local.y, px - local.x)
      const cx = view.centerX
      const cy = view.centerY
      const rx = view.width / 2 - margin
      const ry = view.height / 2 - margin
      const ax = cx + Math.cos(angle) * rx
      const ay = cy + Math.sin(angle) * ry
      const dirX = Math.cos(angle)
      const dirY = Math.sin(angle)
      const sideX = -dirY
      const sideY = dirX
      const tip = size
      const back = size * 0.72
      const wing = size * 0.7 * squash
      const face = squash >= 0 ? 0xf0d36b : 0xc4a24a
      this.arrows.fillStyle(face, 1)
      this.arrows.fillTriangle(
        ax + dirX * tip,
        ay + dirY * tip,
        ax - dirX * back + sideX * wing,
        ay - dirY * back + sideY * wing,
        ax - dirX * back - sideX * wing,
        ay - dirY * back - sideY * wing,
      )
    }
  }

  private destroyView(id: string) {
    const view = this.views.get(id)
    if (!view) {
      return
    }
    view.body.destroy()
    view.label.destroy()
    view.bubble.destroy()
    this.views.delete(id)
  }

  private shelfAt(tx: number, ty: number) {
    if (this.shelfByTile.size === 0) {
      for (const shelf of this.mapLoader.shelves) {
        this.shelfByTile.set(`${shelf.tx},${shelf.ty}`, shelf)
      }
    }
    return this.shelfByTile.get(`${tx},${ty}`) ?? null
  }

  private nearestShelf(x: number, y: number) {
    let best: ShelfRecord | null = null
    let bestDist = Number.POSITIVE_INFINITY
    for (const shelf of this.mapLoader.shelves) {
      if (!isNearShelf(x, y, shelf)) {
        continue
      }
      const dist = distanceTiles(x, y, shelf.tx * TILE_SIZE + TILE_SIZE / 2, shelf.ty * TILE_SIZE + TILE_SIZE / 2)
      if (dist < bestDist) {
        bestDist = dist
        best = shelf
      }
    }
    return best
  }

  private approachOrOpen(shelf: ShelfRecord) {
    const local = this.players.get(this.localId)
    if (local && isNearShelf(local.x, local.y, shelf)) {
      this.pendingShelf = null
      this.tryOpenShelf(shelf)
      return
    }
    this.pendingShelf = shelf
    const grid = this.mapLoader.grid
    if (!local || !grid) {
      return
    }
    const approach = nearestApproachTile(grid, shelf.tx, shelf.ty, local.x, local.y)
    if (approach) {
      this.net.send({ type: 'moveTo', tx: approach.tx, ty: approach.ty })
    }
  }

  private tryOpenShelf(shelf: ShelfRecord) {
    const local = this.players.get(this.localId)
    if (!local || !isNearShelf(local.x, local.y, shelf)) {
      return
    }
    this.onShelf?.(shelf)
  }
}
