import { describe, expect, it } from 'vitest'
import { TILE_SIZE } from './constants.ts'
import { EDGE_FADE_TILES, EDGE_WARP_TILES, edgeDarkness, edgeDistanceTiles } from './edge.ts'

describe('edge darkness', () => {
  it('stays clear inland and reaches black at the warp rim', () => {
    expect(edgeDarkness(EDGE_FADE_TILES)).toBe(0)
    expect(edgeDarkness(EDGE_FADE_TILES + 2)).toBe(0)
    expect(edgeDarkness(EDGE_WARP_TILES)).toBe(1)
    expect(edgeDarkness(EDGE_WARP_TILES - 1)).toBe(1)
    const mid = edgeDarkness((EDGE_FADE_TILES + EDGE_WARP_TILES) / 2)
    expect(mid).toBeGreaterThan(0.05)
    expect(mid).toBeLessThan(0.2)
    expect(edgeDarkness(EDGE_WARP_TILES + 1)).toBeGreaterThan(mid)
  })

  it('measures distance to the nearest map bound', () => {
    expect(edgeDistanceTiles(5 * TILE_SIZE, 40 * TILE_SIZE, 256, 256)).toBe(5)
  })
})
