import Phaser from 'phaser'
import {
  CAMERA_ZOOM,
  CHAT_BUBBLE_MS,
  TILE_BUSH,
  TILE_CARPET,
  TILE_FOREST,
  TILE_SHELF,
  TILE_SIZE,
  TILE_TREE,
  TILE_WALL,
  edgeDarkness,
  edgeDistanceTiles,
  shelfHeight,
  distanceTiles,
  isNearShelf,
  nearestApproachTile,
  nearestReachableStandTile,
  tileAt,
  tileOffset,
  worldToTile,
  type PlayerSnapshot,
  type ServerMessage,
  type ShelfRecord,
} from '@sodoroom/shared'
import { trimChatStack } from '../chat-stack.ts'
import type { MapLoader } from '../map-loader.ts'
import type { Net } from '../net.ts'
import { ENV_ATLAS_KEY, type EnvFrameName } from './env-atlas.ts'
import {
  bushFrame,
  paintWorldTile,
  stampEnvFrame,
  stampShelfProp,
  treeFrame,
  type AtlasImage,
} from './env-art.ts'

type ChatBubble = {
  node: Phaser.GameObjects.Text
  until: number
  born: number
}

type PendingChat = {
  text: string
  until: number
}

type AvatarView = {
  body: Phaser.GameObjects.Image
  label: Phaser.GameObjects.Text
  bubbles: ChatBubble[]
  x: number
  y: number
}

const BUBBLE_APPEAR_MS = 480
const BUBBLE_RISE = 10
const BUBBLE_GAP = 4
const AVATAR_SIZE = TILE_SIZE / 2
const AVATAR_PAD = 4
const AVATAR_TEX = AVATAR_SIZE + AVATAR_PAD * 2
const AVATAR_FRAMES = 32
const AVATAR_FRAME_MS = 36
const AVATAR_ALPHA = 0.82
const AVATAR_BOB = 1
const AVATAR_BOB_MS = 2200
const AVATAR_LABEL_GAP = 12

const CARPET_COLOR = '#7a3040'

const squareDepth = (x: number, y: number, cx: number, cy: number, angle: number) => {
  const dx = x - cx
  const dy = y - cy
  const c = Math.cos(-angle)
  const s = Math.sin(-angle)
  return Math.max(Math.abs(dx * c - dy * s), Math.abs(dx * s + dy * c))
}

const paintAvatarDeity = (
  ctx: CanvasRenderingContext2D,
  outline: string,
  frame: number,
) => {
  const center = (AVATAR_TEX - 1) / 2
  const turn = (frame / AVATAR_FRAMES) * Math.PI * 2
  const shimmer = 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(turn * 6))
  const half = AVATAR_SIZE / 2 - 2.1
  const stroke = 1.15
  for (let y = 0; y < AVATAR_TEX; y += 1) {
    for (let x = 0; x < AVATAR_TEX; x += 1) {
      const px = x + 0.5
      const py = y + 0.5
      const first = squareDepth(px, py, center, center, turn)
      const other = squareDepth(px, py, center, center, turn + Math.PI / 4)
      const inFirst = first <= half
      const inSecond = other <= half
      if (!inFirst && !inSecond) {
        continue
      }
      const edge =
        (inFirst && first > half - stroke) || (inSecond && other > half - stroke)
      ctx.globalAlpha = inFirst ? 1 : shimmer
      ctx.fillStyle = edge ? outline : '#0b0b10'
      ctx.fillRect(x, y, 1, 1)
    }
  }
  ctx.globalAlpha = 1
  const sparks = [
    [Math.cos(turn * 1.7), Math.sin(turn * 1.7), 0],
    [Math.cos(turn * 1.7 + 2.2), Math.sin(turn * 1.7 + 2.2), 1],
    [Math.cos(-turn * 1.3 + 0.8), Math.sin(-turn * 1.3 + 0.8), 2],
  ] as const
  for (const [sx, sy, slot] of sparks) {
    if ((Math.floor((frame * 16) / AVATAR_FRAMES) + slot) % 3 === 0) {
      continue
    }
    const px = Math.round(center + sx * (half + 3))
    const py = Math.round(center + sy * (half + 3))
    if (px < 0 || py < 0 || px >= AVATAR_TEX || py >= AVATAR_TEX) {
      continue
    }
    ctx.fillStyle = outline
    ctx.fillRect(px, py, 1, 1)
  }
}

const atlasImage = (scene: Phaser.Scene): AtlasImage | null => {
  if (!scene.textures.exists(ENV_ATLAS_KEY)) {
    return null
  }
  const source = scene.textures.get(ENV_ATLAS_KEY).getSourceImage()
  if (source instanceof HTMLImageElement || source instanceof HTMLCanvasElement) {
    return source
  }
  return null
}

export class WorldScene extends Phaser.Scene {
  private mapLoader!: MapLoader
  private net!: Net
  private localId = ''
  private players = new Map<string, PlayerSnapshot>()
  private views = new Map<string, AvatarView>()
  private tiles = new Map<string, Phaser.GameObjects.Image>()
  private tall = new Map<string, Phaser.GameObjects.Image>()
  private pendingBubbles = new Map<string, PendingChat[]>()
  private arrows!: Phaser.GameObjects.Graphics
  private fog!: Phaser.GameObjects.Image
  private fogCanvas: HTMLCanvasElement | null = null
  private edgeFog!: Phaser.GameObjects.Rectangle
  private fogAlpha = 0
  private edgeFogAlpha = 0
  private held = new Set<string>()
  private interactQueued = false
  private newBookQueued = false
  private lastDir = { dx: 0, dy: 0 }
  private camX = 0
  private camY = 0
  private camReady = false
  private onShelf: ((shelf: ShelfRecord) => void) | null = null
  private onNewBook: ((shelf: ShelfRecord) => void) | null = null
  private onShelfPrompt: ((shelf: ShelfRecord | null) => void) | null = null
  private destMark!: Phaser.GameObjects.Graphics
  private destTile: { tx: number; ty: number } | null = null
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
    onNewBook: (shelf: ShelfRecord) => void
    onShelfPrompt: (shelf: ShelfRecord | null) => void
  }) {
    this.mapLoader = data.mapLoader
    this.net = data.net
    this.onShelf = data.onShelf
    this.onNewBook = data.onNewBook
    this.onShelfPrompt = data.onShelfPrompt
  }

  create() {
    this.cameras.main.setBackgroundColor('#000000')
    this.cameras.main.setZoom(CAMERA_ZOOM)
    this.createAvatarTextures()
    this.createPropTextures()
    this.arrows = this.add.graphics().setDepth(20010)
    this.destMark = this.add.graphics().setDepth(19900)
    this.fogCanvas = document.createElement('canvas')
    this.fogCanvas.width = Math.max(1, Math.floor(this.scale.width))
    this.fogCanvas.height = Math.max(1, Math.floor(this.scale.height))
    if (this.textures.exists('forest-fog')) {
      this.textures.remove('forest-fog')
    }
    this.textures.addCanvas('forest-fog', this.fogCanvas)
    this.fog = this.add
      .image(0, 0, 'forest-fog')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(20000)
      .setAlpha(0)
      .setVisible(false)
    this.edgeFog = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 1)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(20002)
      .setAlpha(0)
      .setVisible(false)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', this.onKeyDown)
      window.removeEventListener('keyup', this.onKeyUp)
      this.onShelfPrompt?.(null)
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
      const grid = this.mapLoader.grid
      const local = this.players.get(this.localId)
      if (!grid || !local) {
        return
      }
      const stand = nearestReachableStandTile(
        grid,
        worldToTile(local.x),
        worldToTile(local.y),
        tx,
        ty,
      )
      if (!stand) {
        return
      }
      this.markDest(stand.tx, stand.ty)
      this.net.send({ type: 'moveTo', tx: stand.tx, ty: stand.ty })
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
        dy: dy === 0 ? 0 : dy > 0 ? 1 : -1,
      }
      if (next.dx !== this.lastDir.dx || next.dy !== this.lastDir.dy) {
        this.lastDir = next
        this.pendingShelf = null
        this.clearDest()
        this.net.send({ type: 'move', dx: next.dx, dy: next.dy })
      }
    }

    const local = this.players.get(this.localId)
    const nearby = local ? this.nearestShelf(local.x, local.y) : null
    this.onShelfPrompt?.(nearby && !this.chatOpen && !this.panelOpen ? nearby : null)

    if (this.interactQueued) {
      this.interactQueued = false
      if (!this.panelOpen && nearby) {
        this.tryOpenShelf(nearby)
      }
    }
    if (this.newBookQueued) {
      this.newBookQueued = false
      if (!this.panelOpen && nearby) {
        this.tryNewBook(nearby)
      }
    }
    if (local && this.destTile && worldToTile(local.x) === this.destTile.tx && worldToTile(local.y) === this.destTile.ty) {
      this.clearDest()
    }

    this.redrawChunks()
    this.syncTallProps()
    this.highlightNearShelf(nearby)
    this.syncAvatars(delta)
    this.fadeTallProps()
    this.drawArrows()
    this.drawDestMark()
    if (local) {
      const view = this.views.get(this.localId)
      const px = view?.x ?? local.x
      const py = view?.y ?? local.y
      if (this.camReady && Math.hypot(px - this.camX, py - this.camY) > 96) {
        this.camX = px
        this.camY = py
        this.cameras.main.centerOn(px, py)
      } else {
        this.followCamera(delta, px, py)
      }
    }
    this.syncForestFog(delta, local)
    if (local) {
      void this.mapLoader.ensureAround(worldToTile(local.x), worldToTile(local.y))
      if (this.pendingShelf && isNearShelf(local.x, local.y, this.pendingShelf)) {
        this.tryOpenShelf(this.pendingShelf)
        this.pendingShelf = null
      }
    }
  }

  private inForest(x: number, y: number) {
    const grid = this.mapLoader.grid
    if (!grid) {
      return false
    }
    const tx = worldToTile(x)
    const ty = worldToTile(y)
    const kind = tileAt(grid, tx, ty)
    if (kind === TILE_FOREST || kind === TILE_TREE) {
      return true
    }
    if (kind !== TILE_BUSH) {
      return false
    }
    return (
      tileAt(grid, tx + 1, ty) === TILE_FOREST ||
      tileAt(grid, tx - 1, ty) === TILE_FOREST ||
      tileAt(grid, tx, ty + 1) === TILE_FOREST ||
      tileAt(grid, tx, ty - 1) === TILE_FOREST
    )
  }

  private syncForestFog(delta: number, local: PlayerSnapshot | undefined) {
    const cam = this.cameras.main
    if (
      this.fogCanvas &&
      (this.fogCanvas.width !== cam.width || this.fogCanvas.height !== cam.height)
    ) {
      const fogTexture = this.textures.get('forest-fog') as Phaser.Textures.CanvasTexture
      fogTexture.setSize(Math.max(1, Math.floor(cam.width)), Math.max(1, Math.floor(cam.height)))
      this.fogCanvas = fogTexture.getCanvas()
      this.fog.setTexture('forest-fog')
      this.fog.setDisplaySize(cam.width, cam.height)
    }
    const canvas = this.fogCanvas
    if (this.edgeFog.width !== cam.width || this.edgeFog.height !== cam.height) {
      this.edgeFog.setSize(cam.width, cam.height)
    }
    const ease = 1 - Math.exp(-delta / 220)
    const forestTarget = local && this.inForest(local.x, local.y) ? 1 : 0
    this.fogAlpha += (forestTarget - this.fogAlpha) * ease
    if (this.fogAlpha < 0.01 || !canvas || !local) {
      this.fogAlpha = this.fogAlpha < 0.01 ? 0 : this.fogAlpha
      this.fog.setVisible(false)
    } else {
      const ctx = canvas.getContext('2d')
      if (ctx) {
        const view = this.views.get(this.localId)
        const zoom = cam.zoom
        const sx = ((view?.x ?? local.x) - cam.worldView.x) * zoom
        const sy = ((view?.y ?? local.y) - cam.worldView.y) * zoom
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        const radius = Math.hypot(canvas.width, canvas.height) * 0.62
        const gradient = ctx.createRadialGradient(sx, sy, 28, sx, sy, radius)
        gradient.addColorStop(0, 'rgba(255,255,255,0)')
        gradient.addColorStop(0.28, `rgba(250,252,254,${0.16 * this.fogAlpha})`)
        gradient.addColorStop(0.58, `rgba(244,248,252,${0.4 * this.fogAlpha})`)
        gradient.addColorStop(1, `rgba(236,242,246,${0.78 * this.fogAlpha})`)
        ctx.fillStyle = gradient
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        const fogTexture = this.textures.get('forest-fog') as Phaser.Textures.CanvasTexture
        fogTexture.refresh()
      }
      this.fog.setVisible(true)
      this.fog.setAlpha(1)
    }

    const manifest = this.mapLoader.manifest
    let edgeTarget = 0
    if (local && manifest) {
      edgeTarget = edgeDarkness(
        edgeDistanceTiles(local.x, local.y, manifest.width, manifest.height),
      )
    }
    this.edgeFogAlpha += (edgeTarget - this.edgeFogAlpha) * ease
    if (edgeTarget >= 0.96) {
      this.edgeFogAlpha = 1
    }
    if (this.edgeFogAlpha < 0.01) {
      this.edgeFogAlpha = 0
      this.edgeFog.setVisible(false)
      return
    }
    this.edgeFog.setVisible(true)
    this.edgeFog.setAlpha(this.edgeFogAlpha)
  }

  private followCamera(delta: number, x: number, y: number) {
    const cam = this.cameras.main
    if (!this.camReady) {
      cam.centerOn(x, y)
      this.camX = x
      this.camY = y
      this.camReady = true
      return
    }
    const halfW = 52
    const halfH = 36
    let targetX = this.camX
    let targetY = this.camY
    if (x < this.camX - halfW) {
      targetX = x + halfW
    } else if (x > this.camX + halfW) {
      targetX = x - halfW
    }
    if (y < this.camY - halfH) {
      targetY = y + halfH
    } else if (y > this.camY + halfH) {
      targetY = y - halfH
    }
    const dist = Math.hypot(targetX - this.camX, targetY - this.camY)
    const ease = 1 - Math.exp(-delta / (90 + Math.min(dist, 80)))
    this.camX += (targetX - this.camX) * ease
    this.camY += (targetY - this.camY) * ease
    cam.centerOn(this.camX, this.camY)
  }

  private trackKey(event: KeyboardEvent, down: boolean) {
    const target = event.target
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      return
    }
    const key = event.key.toLowerCase()
    if (
      key === 'arrowup' ||
      key === 'arrowdown' ||
      key === 'arrowleft' ||
      key === 'arrowright' ||
      key === 'w' ||
      key === 'a' ||
      key === 's' ||
      key === 'd'
    ) {
      event.preventDefault()
    }
    if (down) {
      this.held.add(key)
      const panel = document.querySelector('.panel')
      const panelOpen = panel instanceof HTMLElement && !panel.hidden
      if (key === 'f' && !panelOpen) {
        this.interactQueued = true
      }
      if (key === 'n' && !panelOpen) {
        this.newBookQueued = true
      }
      return
    }
    this.held.delete(key)
  }

  private onNet(message: ServerMessage) {
    if (message.type === 'welcome') {
      this.localId = message.playerId
      void this.mapLoader.ensureAround(worldToTile(message.x), worldToTile(message.y))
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
      this.pendingBubbles.delete(message.playerId)
      this.destroyView(message.playerId)
      return
    }
    if (message.type === 'chat') {
      const queued = this.pendingBubbles.get(message.playerId) ?? []
      queued.push({
        text: message.text,
        until: Date.now() + CHAT_BUBBLE_MS,
      })
      this.pendingBubbles.set(message.playerId, trimChatStack(queued))
    }
  }

  private createAvatarTextures() {
    for (const [key, outline] of [
      ['avatar-local', '#f4efe4'],
      ['avatar-remote', '#c5daf4'],
    ] as const) {
      for (let frame = 0; frame < AVATAR_FRAMES; frame += 1) {
        const textureKey = `${key}-${frame}`
        if (this.textures.exists(textureKey)) {
          this.textures.remove(textureKey)
        }
        const canvas = document.createElement('canvas')
        canvas.width = AVATAR_TEX
        canvas.height = AVATAR_TEX
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          continue
        }
        paintAvatarDeity(ctx, outline, frame)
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
        const atlas = atlasImage(this)
        if (!atlas) {
          continue
        }
        const canvas = document.createElement('canvas')
        canvas.width = size * TILE_SIZE
        canvas.height = size * TILE_SIZE
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          continue
        }
        ctx.imageSmoothingEnabled = false
        ctx.fillStyle = '#000'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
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
            paintWorldTile(
              ctx,
              atlas,
              kind,
              tx,
              ty,
              lx * TILE_SIZE,
              ly * TILE_SIZE,
              forestGround,
              kind === TILE_CARPET ? CARPET_COLOR : '',
              neighbor,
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
    const atlas = atlasImage(this)
    if (!atlas) {
      return
    }
    const stamp = (key: string, frame: EnvFrameName, scale = 1) => {
      if (this.textures.exists(key)) {
        return
      }
      this.textures.addCanvas(key, stampEnvFrame(atlas, frame, scale))
    }
    stamp('prop-tree-0', 'tree-0', 2)
    stamp('prop-tree-1', 'tree-1', 2)
    stamp('prop-tree-2', 'tree-2', 2)
    stamp('prop-tree-3', 'tree-3', 2)
    stamp('prop-bush-0', 'bush-0')
    stamp('prop-bush-1', 'bush-1')
    stamp('prop-bush-2', 'bush-2')
    stamp('prop-bush-3', 'bush-3')
    stamp('prop-shelf-1', 'shelf-1')
    stamp('prop-shelf-2', 'shelf-2')
    stamp('prop-shelf-3', 'shelf-3')
    stamp('prop-shelf-4', 'shelf-4')
    for (const height of [1, 2, 3, 4] as const) {
      const key = `prop-shelf-${height}-cap`
      if (!this.textures.exists(key)) {
        this.textures.addCanvas(key, stampShelfProp(atlas, `shelf-${height}`, true))
      }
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
            texture = `prop-${treeFrame(tx, ty)}`
          } else if (kind === TILE_BUSH) {
            const grid = this.mapLoader.grid
            const forestBush =
              grid &&
              (tileAt(grid, tx + 1, ty) === TILE_FOREST ||
                tileAt(grid, tx - 1, ty) === TILE_FOREST ||
                tileAt(grid, tx, ty + 1) === TILE_FOREST ||
                tileAt(grid, tx, ty - 1) === TILE_FOREST)
            texture = forestBush ? `prop-${bushFrame(tx, ty)}` : ''
          } else if (kind === TILE_SHELF) {
            const shelf = this.shelfAt(tx, ty)
            const grid = this.mapLoader.grid
            const capped = !grid || tileAt(grid, tx, ty - 1) !== TILE_SHELF
            texture = `prop-shelf-${shelfHeight(shelf ?? { height: 1 })}${capped ? '-cap' : ''}`
          }
          if (!texture) {
            continue
          }
          const key = `${tx},${ty}`
          live.add(key)
          const existing = this.tall.get(key)
          if (existing) {
            if (existing.texture.key !== texture) {
              existing.setTexture(texture)
            }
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
      if (image.texture.key.startsWith('prop-bush')) {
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
    const frame = Math.floor(now / AVATAR_FRAME_MS) % AVATAR_FRAMES
    const follow = 1 - Math.exp(-delta / 70)
    const localFollow = 1 - Math.exp(-delta / 42)
    for (const player of this.players.values()) {
      let view = this.views.get(player.id)
      const local = player.id === this.localId
      if (!view) {
        view = {
          body: this.add
            .image(player.x, player.y, `${local ? 'avatar-local' : 'avatar-remote'}-${frame}`)
            .setAlpha(AVATAR_ALPHA)
            .setDepth(5),
          label: this.add
            .text(player.x, player.y - AVATAR_LABEL_GAP, player.name, {
              fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
              fontSize: '16px',
              color: '#fff8ea',
              stroke: '#1a1420',
              strokeThickness: 4,
              resolution: 2,
            })
            .setOrigin(0.5, 1)
            .setDepth(6),
          bubbles: [],
          x: player.x,
          y: player.y,
        }
        this.views.set(player.id, view)
      }
      const pending = this.pendingBubbles.get(player.id)
      if (pending) {
        const bubbleNow = Date.now()
        for (const item of pending) {
          if (item.until > bubbleNow) {
            view.bubbles.push(this.spawnBubble(view, item, bubbleNow))
          }
        }
        view.bubbles = this.trimBubbles(view.bubbles)
        this.pendingBubbles.delete(player.id)
      }
      const snap = Math.hypot(player.x - view.x, player.y - view.y) > 72
      const blend = local ? localFollow : follow
      if (snap) {
        view.x = player.x
        view.y = player.y
      } else {
        view.x += (player.x - view.x) * blend
        view.y += (player.y - view.y) * blend
      }
      const bob = Math.sin((now / AVATAR_BOB_MS) * Math.PI * 2) * AVATAR_BOB
      view.body.setTexture(`${local ? 'avatar-local' : 'avatar-remote'}-${frame}`)
      view.body.setAlpha(AVATAR_ALPHA)
      view.body.setPosition(view.x, view.y + bob)
      view.body.setDepth(view.y)
      view.label.setPosition(view.x, view.y - AVATAR_LABEL_GAP + bob)
      view.label.setDepth(view.y + 1)
      const onScreen = camera.worldView.contains(view.x, view.y)
      this.layoutBubbles(view, Date.now(), onScreen)
    }
    for (const id of [...this.views.keys()]) {
      if (!this.players.has(id)) {
        this.pendingBubbles.delete(id)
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
    for (const bubble of view.bubbles) {
      bubble.node.destroy()
    }
    this.views.delete(id)
  }

  private spawnBubble(view: AvatarView, item: PendingChat, now: number): ChatBubble {
    const node = this.add
      .text(view.x, view.y - 44, item.text, {
        fontFamily: '"Press Start 2P", monospace',
        fontSize: '8px',
        color: '#f4efe4',
        backgroundColor: 'rgba(8, 8, 12, 0.42)',
        padding: { x: 8, y: 5 },
        resolution: 2,
        align: 'center',
        wordWrap: { width: 220 },
      })
      .setOrigin(0.5, 1)
      .setDepth(7)
      .setAlpha(0)
    return { node, until: item.until, born: now }
  }

  private trimBubbles(bubbles: ChatBubble[]) {
    const kept = trimChatStack(bubbles)
    for (const bubble of bubbles) {
      if (!kept.includes(bubble)) {
        bubble.node.destroy()
      }
    }
    return kept
  }

  private layoutBubbles(view: AvatarView, now: number, onScreen: boolean) {
    const live: ChatBubble[] = []
    for (const bubble of view.bubbles) {
      if (bubble.until > now) {
        live.push(bubble)
      } else {
        bubble.node.destroy()
      }
    }
    view.bubbles = live
    let cursor = view.y - 44
    for (let index = live.length - 1; index >= 0; index -= 1) {
      const bubble = live[index]
      if (!bubble) {
        continue
      }
      const appear = Math.min(1, (now - bubble.born) / BUBBLE_APPEAR_MS)
      const eased = appear * appear * (3 - 2 * appear)
      bubble.node.setPosition(view.x, cursor - (1 - eased) * BUBBLE_RISE)
      bubble.node.setAlpha(eased)
      bubble.node.setDepth(view.y + 2)
      bubble.node.setVisible(onScreen)
      cursor -= bubble.node.height + BUBBLE_GAP
    }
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
      this.markDest(approach.tx, approach.ty)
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

  private tryNewBook(shelf: ShelfRecord) {
    const local = this.players.get(this.localId)
    if (!local || !isNearShelf(local.x, local.y, shelf)) {
      return
    }
    this.onNewBook?.(shelf)
  }

  private markDest(tx: number, ty: number) {
    this.destTile = { tx, ty }
  }

  private clearDest() {
    this.destTile = null
    this.destMark.clear()
  }

  private drawDestMark() {
    this.destMark.clear()
    if (!this.destTile) {
      return
    }
    const x = this.destTile.tx * TILE_SIZE + TILE_SIZE / 2
    const y = this.destTile.ty * TILE_SIZE + TILE_SIZE / 2
    const pulse = 7 + Math.round(Math.sin(this.time.now / 140) * 2)
    this.destMark.lineStyle(2, 0xf0d36b, 0.95)
    this.destMark.strokeRect(x - pulse, y - pulse, pulse * 2, pulse * 2)
    this.destMark.lineBetween(x - 4, y, x + 4, y)
    this.destMark.lineBetween(x, y - 4, x, y + 4)
  }
}
