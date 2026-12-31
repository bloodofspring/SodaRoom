import { PLAYER_RADIUS, TILE_SIZE } from './constants.ts'
import { inBounds, isWalkableTile } from './map.ts'

export type CollisionGrid = {
  width: number
  height: number
  tiles: Uint8Array | number[]
}

export const tileAt = (grid: CollisionGrid, tx: number, ty: number) => {
  if (!inBounds(tx, ty, grid.width, grid.height)) {
    return 0
  }
  return grid.tiles[ty * grid.width + tx] ?? 0
}

export const worldToTile = (value: number) => Math.floor(value / TILE_SIZE)

export const tileCenter = (tile: number) => tile * TILE_SIZE + TILE_SIZE / 2

export const canOccupy = (grid: CollisionGrid, x: number, y: number) => {
  const samples: Array<[number, number]> = [
    [x - PLAYER_RADIUS, y - PLAYER_RADIUS],
    [x + PLAYER_RADIUS, y - PLAYER_RADIUS],
    [x - PLAYER_RADIUS, y + PLAYER_RADIUS],
    [x + PLAYER_RADIUS, y + PLAYER_RADIUS],
  ]
  return samples.every(([sx, sy]) =>
    isWalkableTile(tileAt(grid, worldToTile(sx), worldToTile(sy))),
  )
}

export const tryMove = (
  grid: CollisionGrid,
  x: number,
  y: number,
  dx: number,
  dy: number,
) => {
  const nextX = x + dx
  const nextY = y + dy
  if (canOccupy(grid, nextX, nextY)) {
    return { x: nextX, y: nextY }
  }
  if (canOccupy(grid, nextX, y)) {
    return { x: nextX, y }
  }
  if (canOccupy(grid, x, nextY)) {
    return { x, y: nextY }
  }
  return { x, y }
}

export const distanceTiles = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
) => {
  const dx = ax - bx
  const dy = ay - by
  return Math.hypot(dx, dy) / TILE_SIZE
}

const APPROACH_OFFSETS: Array<[number, number]> = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]

export const nearestApproachTile = (
  grid: CollisionGrid,
  tx: number,
  ty: number,
  fromX: number,
  fromY: number,
) => {
  let best: { tx: number; ty: number } | null = null
  let bestDist = Number.POSITIVE_INFINITY
  for (const [dx, dy] of APPROACH_OFFSETS) {
    const nx = tx + dx
    const ny = ty + dy
    if (!canOccupy(grid, tileCenter(nx), tileCenter(ny))) {
      continue
    }
    const dist = distanceTiles(fromX, fromY, tileCenter(nx), tileCenter(ny))
    if (dist < bestDist) {
      bestDist = dist
      best = { tx: nx, ty: ny }
    }
  }
  return best
}
