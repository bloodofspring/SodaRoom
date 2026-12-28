import { describe, expect, it } from 'vitest'
import { TILE_FLOOR, TILE_SIZE, TILE_WALL } from './constants.ts'
import { canOccupy, tileAt, tileCenter } from './collision.ts'
import { EDGE_SAFE_TILES, edgeDistanceTiles } from './edge.ts'
import { isWalkableTile } from './map.ts'
import { pickSpawnTile } from './spawn.ts'

const size = 40
const tiles = new Array<number>(size * size).fill(TILE_WALL)
for (let ty = 1; ty < size - 1; ty += 1) {
  for (let tx = 1; tx < size - 1; tx += 1) {
    tiles[ty * size + tx] = TILE_FLOOR
  }
}
const grid = { width: size, height: size, tiles }

describe('pickSpawnTile', () => {
  it('returns a walkable inland tile', () => {
    const spawn = pickSpawnTile(grid, [], () => 0.3)
    const x = tileCenter(spawn.tx)
    const y = tileCenter(spawn.ty)
    expect(isWalkableTile(tileAt(grid, spawn.tx, spawn.ty))).toBe(true)
    expect(canOccupy(grid, x, y)).toBe(true)
    expect(edgeDistanceTiles(x, y, size, size)).toBeGreaterThanOrEqual(EDGE_SAFE_TILES)
  })

  it('keeps a new spawn away from players already on the map', () => {
    const first = pickSpawnTile(grid, [], () => 0.1)
    const second = pickSpawnTile(
      grid,
      [{ x: tileCenter(first.tx), y: tileCenter(first.ty) }],
      () => 0.1,
    )
    expect(second).not.toEqual(first)
    expect(
      Math.hypot(
        tileCenter(second.tx) - tileCenter(first.tx),
        tileCenter(second.ty) - tileCenter(first.ty),
      ),
    ).toBeGreaterThanOrEqual(TILE_SIZE * 6)
  })
})
