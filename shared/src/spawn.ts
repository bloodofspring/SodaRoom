import { canOccupy, tileAt, tileCenter, type CollisionGrid } from './collision.ts'
import { EDGE_SAFE_TILES, edgeDistanceTiles } from './edge.ts'
import { isWalkableTile } from './map.ts'
import { TILE_SIZE } from './constants.ts'

const SPAWN_GAP = TILE_SIZE * 6

export const pickSpawnTile = (
  grid: CollisionGrid,
  occupied: Array<{ x: number; y: number }>,
  rng: () => number = Math.random,
) => {
  const open: Array<{ tx: number; ty: number }> = []
  const spaced: Array<{ tx: number; ty: number }> = []
  for (let ty = 1; ty < grid.height - 1; ty += 1) {
    for (let tx = 1; tx < grid.width - 1; tx += 1) {
      if (!isWalkableTile(tileAt(grid, tx, ty))) {
        continue
      }
      const x = tileCenter(tx)
      const y = tileCenter(ty)
      if (
        !canOccupy(grid, x, y) ||
        edgeDistanceTiles(x, y, grid.width, grid.height) < EDGE_SAFE_TILES
      ) {
        continue
      }
      const tile = { tx, ty }
      open.push(tile)
      const clear = occupied.every(
        (player) => Math.hypot(player.x - x, player.y - y) >= SPAWN_GAP,
      )
      if (clear) {
        spaced.push(tile)
      }
    }
  }
  const pool = spaced.length > 0 ? spaced : open
  if (pool.length === 0) {
    return { tx: 1, ty: 1 }
  }
  return pool[Math.floor(rng() * pool.length)] ?? pool[0] ?? { tx: 1, ty: 1 }
}
