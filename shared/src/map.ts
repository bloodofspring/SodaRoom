import {
  CHUNK_SIZE,
  SHELF_BOOKS_PER_ROW,
  TILE_BUSH,
  TILE_CARPET,
  TILE_FLOOR,
  TILE_FOREST,
  TILE_GRASS,
  TILE_SHELF,
  TILE_TREE,
  TILE_WALL,
} from './constants.ts'

export type TileKind =
  | typeof TILE_WALL
  | typeof TILE_FLOOR
  | typeof TILE_SHELF
  | typeof TILE_FOREST
  | typeof TILE_TREE
  | typeof TILE_BUSH
  | typeof TILE_CARPET
  | typeof TILE_GRASS

export type MapManifest = {
  seed: number
  width: number
  height: number
  tileSize: number
  chunkSize: number
  spawnTx: number
  spawnTy: number
  chunkCountX: number
  chunkCountY: number
}

export type MapChunk = {
  cx: number
  cy: number
  tiles: number[]
}

export type ShelfRecord = {
  id: string
  tx: number
  ty: number
  height: number
}

export const chunkIndex = (tx: number, ty: number, chunkSize = CHUNK_SIZE) => ({
  cx: Math.floor(tx / chunkSize),
  cy: Math.floor(ty / chunkSize),
  lx: ((tx % chunkSize) + chunkSize) % chunkSize,
  ly: ((ty % chunkSize) + chunkSize) % chunkSize,
})

export const tileOffset = (lx: number, ly: number, chunkSize = CHUNK_SIZE) =>
  ly * chunkSize + lx

export const isWalkableTile = (kind: number) =>
  kind === TILE_FLOOR ||
  kind === TILE_FOREST ||
  kind === TILE_BUSH ||
  kind === TILE_CARPET ||
  kind === TILE_GRASS

export const shelfHeight = (shelf: { height?: number }) => {
  const height = shelf.height ?? 1
  if (height < 1) {
    return 1
  }
  if (height > 4) {
    return 4
  }
  return height
}

export const shelfRowCount = (height: number) => shelfHeight({ height }) * 2

export const shelfCapacity = (height: number) =>
  shelfRowCount(height) * SHELF_BOOKS_PER_ROW

export const inBounds = (tx: number, ty: number, width: number, height: number) =>
  tx >= 0 && ty >= 0 && tx < width && ty < height
