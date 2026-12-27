import {
  TILE_BUSH,
  TILE_CARPET,
  TILE_FLOOR,
  TILE_FOREST,
  TILE_GRASS,
  TILE_SHELF,
  TILE_SIZE,
  TILE_TREE,
  TILE_WALL,
} from '@sodoroom/shared'
import { ENV_FRAMES, type EnvFrameName } from './env-atlas.ts'

export type AtlasImage = HTMLImageElement | HTMLCanvasElement

const FLOOR_FRAMES = ['floor-wood-0', 'floor-wood-1', 'floor-wood-2', 'floor-wood-3'] as const
const WALL_FRAMES = [
  'wall-brick-brown-0',
  'wall-brick-brown-1',
  'wall-brick-brown-2',
  'wall-brick-brown-3',
] as const

const GRASS_FRAMES = [
  'grass-0',
  'grass-1',
  'grass-2',
  'grass-flower-red',
  'grass-flower-yellow',
  'grass-flower-blue',
  'grass-mix',
] as const

const WALL_THICKNESS = 10

export const tileHash = (tx: number, ty: number, salt = 0) =>
  Math.abs((tx * 73856093) ^ (ty * 19349663) ^ (salt * 83492791))

const pick = <T,>(items: readonly T[], tx: number, ty: number, salt = 0) =>
  items[tileHash(tx, ty, salt) % items.length] ?? items[0]

export const drawEnvFrame = (
  ctx: CanvasRenderingContext2D,
  atlas: AtlasImage,
  name: EnvFrameName,
  dx: number,
  dy: number,
  dw?: number,
  dh?: number,
) => {
  const [sx, sy, sw, sh] = ENV_FRAMES[name]
  ctx.drawImage(atlas, sx, sy, sw, sh, dx, dy, dw ?? sw, dh ?? sh)
}

export const stampShelfProp = (atlas: AtlasImage, name: EnvFrameName, withCap: boolean) => {
  const body = stampEnvFrame(atlas, name)
  if (!withCap) {
    return body
  }
  const capH = 10
  const canvas = document.createElement('canvas')
  canvas.width = body.width
  canvas.height = body.height + capH
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return body
  }
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#4a301c'
  ctx.fillRect(0, 0, canvas.width, capH)
  ctx.fillStyle = '#6d4a2c'
  ctx.fillRect(0, 1, canvas.width, 6)
  ctx.fillStyle = '#8d6238'
  ctx.fillRect(1, 2, canvas.width - 2, 4)
  ctx.fillStyle = '#c4a06a'
  ctx.fillRect(2, 3, canvas.width - 4, 1)
  ctx.fillStyle = '#3a2416'
  ctx.fillRect(0, 0, 1, capH)
  ctx.fillRect(canvas.width - 1, 0, 1, capH)
  ctx.fillStyle = '#24160e'
  ctx.fillRect(0, capH - 2, canvas.width, 2)
  ctx.drawImage(body, 0, capH)
  return canvas
}

export const stampEnvFrame = (atlas: AtlasImage, name: EnvFrameName, scale = 1) => {
  const [, , sw, sh] = ENV_FRAMES[name]
  const canvas = document.createElement('canvas')
  canvas.width = sw * scale
  canvas.height = sh * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return canvas
  }
  ctx.imageSmoothingEnabled = false
  drawEnvFrame(ctx, atlas, name, 0, 0, canvas.width, canvas.height)
  return canvas
}

const floorFrame = (tx: number, ty: number): EnvFrameName => pick(FLOOR_FRAMES, tx, ty) ?? 'floor-wood-0'

const wallFrame = (tx: number, ty: number): EnvFrameName =>
  pick(WALL_FRAMES, tx, ty, 3) ?? 'wall-brick-brown-0'

const grassFrame = (tx: number, ty: number): EnvFrameName => pick(GRASS_FRAMES, tx, ty, 5) ?? 'grass-0'

export const treeFrame = (tx: number, ty: number): EnvFrameName =>
  pick(['tree-0', 'tree-1', 'tree-2', 'tree-3'] as const, tx, ty, 7) ?? 'tree-0'

export const bushFrame = (tx: number, ty: number): EnvFrameName =>
  pick(['bush-0', 'bush-1', 'bush-2', 'bush-3'] as const, tx, ty, 9) ?? 'bush-0'

const dimTile = (ctx: CanvasRenderingContext2D, px: number, py: number, alpha: number) => {
  ctx.fillStyle = '#000'
  ctx.globalAlpha = alpha
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE)
  ctx.globalAlpha = 1
}

const paintWall = (
  ctx: CanvasRenderingContext2D,
  atlas: AtlasImage,
  tx: number,
  ty: number,
  px: number,
  py: number,
  neighbor: (nx: number, ny: number) => number,
) => {
  ctx.fillStyle = '#000'
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE)
  const open = (dx: number, dy: number) => neighbor(tx + dx, ty + dy) !== TILE_WALL
  const north = open(0, -1)
  const south = open(0, 1)
  const east = open(1, 0)
  const west = open(-1, 0)
  const rim =
    north ||
    south ||
    east ||
    west ||
    open(-1, -1) ||
    open(1, -1) ||
    open(-1, 1) ||
    open(1, 1)
  if (!rim) {
    return
  }

  ctx.save()
  ctx.beginPath()
  if (north) {
    ctx.rect(px, py, TILE_SIZE, WALL_THICKNESS)
  }
  if (south) {
    ctx.rect(px, py + TILE_SIZE - WALL_THICKNESS, TILE_SIZE, WALL_THICKNESS)
  }
  if (west) {
    ctx.rect(px, py, WALL_THICKNESS, TILE_SIZE)
  }
  if (east) {
    ctx.rect(px + TILE_SIZE - WALL_THICKNESS, py, WALL_THICKNESS, TILE_SIZE)
  }
  if (!north && !west && open(-1, -1)) {
    ctx.rect(px, py, WALL_THICKNESS, WALL_THICKNESS)
  }
  if (!north && !east && open(1, -1)) {
    ctx.rect(px + TILE_SIZE - WALL_THICKNESS, py, WALL_THICKNESS, WALL_THICKNESS)
  }
  if (!south && !west && open(-1, 1)) {
    ctx.rect(px, py + TILE_SIZE - WALL_THICKNESS, WALL_THICKNESS, WALL_THICKNESS)
  }
  if (!south && !east && open(1, 1)) {
    ctx.rect(px + TILE_SIZE - WALL_THICKNESS, py + TILE_SIZE - WALL_THICKNESS, WALL_THICKNESS, WALL_THICKNESS)
  }
  ctx.clip()
  drawEnvFrame(ctx, atlas, wallFrame(tx, ty), px, py)
  ctx.restore()
  dimTile(ctx, px, py, 0.34)
}

const paintCarpet = (
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  px: number,
  py: number,
  carpet: string,
  neighbor: (nx: number, ny: number) => number,
) => {
  ctx.fillStyle = carpet
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE)
  const weave = (tx + ty) % 2 === 0
  ctx.fillStyle = weave ? '#6a2836' : '#8a3a4a'
  ctx.fillRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 8)
  ctx.fillStyle = '#c4a15a'
  ctx.fillRect(px + 14, py + 6, 4, 4)
  ctx.fillRect(px + 6, py + 14, 4, 4)
  ctx.fillRect(px + 22, py + 14, 4, 4)
  ctx.fillRect(px + 14, py + 22, 4, 4)
  ctx.fillStyle = '#f0d9a0'
  ctx.fillRect(px + 15, py + 15, 2, 2)
  const innerEdge =
    neighbor(tx, ty - 1) !== TILE_CARPET ||
    neighbor(tx, ty + 1) !== TILE_CARPET ||
    neighbor(tx - 1, ty) !== TILE_CARPET ||
    neighbor(tx + 1, ty) !== TILE_CARPET
  if (!innerEdge) {
    const nearBorder =
      neighbor(tx, ty - 2) !== TILE_CARPET ||
      neighbor(tx, ty + 2) !== TILE_CARPET ||
      neighbor(tx - 2, ty) !== TILE_CARPET ||
      neighbor(tx + 2, ty) !== TILE_CARPET
    if (nearBorder) {
      ctx.fillStyle = '#d8c48a'
      ctx.globalAlpha = 0.55
      if (neighbor(tx, ty - 2) !== TILE_CARPET) {
        ctx.fillRect(px, py, TILE_SIZE, 2)
      }
      if (neighbor(tx, ty + 2) !== TILE_CARPET) {
        ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2)
      }
      if (neighbor(tx - 2, ty) !== TILE_CARPET) {
        ctx.fillRect(px, py, 2, TILE_SIZE)
      }
      if (neighbor(tx + 2, ty) !== TILE_CARPET) {
        ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE)
      }
      ctx.globalAlpha = 1
    }
  }
  ctx.fillStyle = '#1a1420'
  ctx.globalAlpha = 0.45
  if (neighbor(tx, ty - 1) !== TILE_CARPET) {
    ctx.fillRect(px, py, TILE_SIZE, 2)
  }
  if (neighbor(tx, ty + 1) !== TILE_CARPET) {
    ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2)
  }
  if (neighbor(tx - 1, ty) !== TILE_CARPET) {
    ctx.fillRect(px, py, 2, TILE_SIZE)
  }
  if (neighbor(tx + 1, ty) !== TILE_CARPET) {
    ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE)
  }
  ctx.globalAlpha = 1
}

const paintFloorShadow = (
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  neighbor: (nx: number, ny: number) => number,
  tx: number,
  ty: number,
) => {
  ctx.fillStyle = '#000'
  ctx.globalAlpha = 0.28
  if (neighbor(tx, ty - 1) === TILE_WALL) {
    ctx.fillRect(px, py, TILE_SIZE, 4)
  }
  if (neighbor(tx, ty + 1) === TILE_WALL) {
    ctx.fillRect(px, py + TILE_SIZE - 3, TILE_SIZE, 3)
  }
  if (neighbor(tx - 1, ty) === TILE_WALL) {
    ctx.fillRect(px, py, 4, TILE_SIZE)
  }
  if (neighbor(tx + 1, ty) === TILE_WALL) {
    ctx.fillRect(px + TILE_SIZE - 3, py, 3, TILE_SIZE)
  }
  ctx.globalAlpha = 1
}

export const paintWorldTile = (
  ctx: CanvasRenderingContext2D,
  atlas: AtlasImage,
  kind: number,
  tx: number,
  ty: number,
  px: number,
  py: number,
  forestGround: boolean,
  carpet: string,
  neighbor: (nx: number, ny: number) => number,
) => {
  const paintFloor = () => drawEnvFrame(ctx, atlas, floorFrame(tx, ty), px, py)
  const paintGrass = () => drawEnvFrame(ctx, atlas, grassFrame(tx, ty), px, py)

  if (kind === TILE_FLOOR || kind === TILE_SHELF) {
    paintFloor()
    paintFloorShadow(ctx, px, py, neighbor, tx, ty)
    dimTile(ctx, px, py, 0.16)
    return
  }
  if (kind === TILE_FOREST || kind === TILE_TREE || (kind === TILE_BUSH && forestGround)) {
    paintGrass()
    paintFloorShadow(ctx, px, py, neighbor, tx, ty)
    dimTile(ctx, px, py, 0.14)
    return
  }
  if (kind === TILE_GRASS || (kind === TILE_BUSH && !forestGround)) {
    paintFloor()
    paintGrass()
    paintFloorShadow(ctx, px, py, neighbor, tx, ty)
    dimTile(ctx, px, py, 0.16)
    return
  }
  if (kind === TILE_CARPET) {
    paintFloor()
    paintCarpet(ctx, tx, ty, px, py, carpet, neighbor)
    paintFloorShadow(ctx, px, py, neighbor, tx, ty)
    dimTile(ctx, px, py, 0.18)
    return
  }
  paintWall(ctx, atlas, tx, ty, px, py, neighbor)
}
