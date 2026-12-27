import { TILE_SIZE } from './constants.ts'

export const EDGE_FADE_TILES = 12
export const EDGE_WARP_TILES = 5.5
export const EDGE_SAFE_TILES = 14

export const edgeDistanceTiles = (x: number, y: number, width: number, height: number) => {
  const worldW = width * TILE_SIZE
  const worldH = height * TILE_SIZE
  return Math.min(x, y, worldW - x, worldH - y) / TILE_SIZE
}

export const edgeDarkness = (distTiles: number) => {
  const span = EDGE_FADE_TILES - EDGE_WARP_TILES
  const t = Math.max(0, Math.min(1, (EDGE_FADE_TILES - distTiles) / span))
  if (t <= 0) {
    return 0
  }
  return (Math.exp(4.5 * t) - 1) / (Math.exp(4.5) - 1)
}
