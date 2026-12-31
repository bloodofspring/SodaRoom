import { describe, expect, it } from 'vitest'
import {
  TILE_BUSH,
  TILE_CARPET,
  TILE_FLOOR,
  TILE_FOREST,
  TILE_GRASS,
  TILE_SIZE,
  TILE_TREE,
  TILE_WALL,
} from './constants.ts'
import { isWalkableTile } from './map.ts'
import { canOccupy, nearestApproachTile, tileCenter, tryMove } from './collision.ts'
import { findPath, nearestReachableStandTile } from './pathfinding.ts'
import { isNearShelf } from './books.ts'
import { chunkIndex } from './map.ts'
import { unreachableFloorTiles } from './connectivity.ts'

const grid = {
  width: 4,
  height: 4,
  tiles: [
    TILE_WALL, TILE_WALL, TILE_WALL, TILE_WALL,
    TILE_WALL, TILE_FLOOR, TILE_FLOOR, TILE_WALL,
    TILE_WALL, TILE_FLOOR, TILE_WALL, TILE_WALL,
    TILE_WALL, TILE_WALL, TILE_WALL, TILE_WALL,
  ],
}

describe('collision', () => {
  it('blocks walking into a wall', () => {
    const x = TILE_SIZE + TILE_SIZE / 2
    const y = TILE_SIZE + TILE_SIZE / 2
    expect(canOccupy(grid, x, y)).toBe(true)
    const moved = tryMove(grid, x, y, -TILE_SIZE, 0)
    expect(moved.x).toBe(x)
  })

  it('treats trees as blocked tiles', () => {
    expect(isWalkableTile(TILE_TREE)).toBe(false)
    expect(isWalkableTile(TILE_FOREST)).toBe(true)
    expect(isWalkableTile(TILE_BUSH)).toBe(true)
    expect(isWalkableTile(TILE_CARPET)).toBe(true)
    expect(isWalkableTile(TILE_GRASS)).toBe(true)
  })
})

describe('pathfinding', () => {
  it('finds a 4-direction path on floor tiles', () => {
    expect(findPath(grid, 1, 1, 2, 1)).toEqual([
      { tx: 1, ty: 1 },
      { tx: 2, ty: 1 },
    ])
  })

  it('cuts a diagonal on open floor instead of walking the rim', () => {
    const open = {
      width: 5,
      height: 5,
      tiles: Array.from({ length: 25 }, (_, index) => {
        const tx = index % 5
        const ty = Math.floor(index / 5)
        return tx === 0 || ty === 0 || tx === 4 || ty === 4 ? TILE_WALL : TILE_FLOOR
      }),
    }
    expect(findPath(open, 1, 1, 3, 3)).toEqual([
      { tx: 1, ty: 1 },
      { tx: 2, ty: 2 },
      { tx: 3, ty: 3 },
    ])
  })

  it('does not cut a diagonal through a wall corner', () => {
    expect(findPath(grid, 1, 1, 1, 2)).toEqual([
      { tx: 1, ty: 1 },
      { tx: 1, ty: 2 },
    ])
    expect(findPath(grid, 1, 2, 2, 1)).toEqual([
      { tx: 1, ty: 2 },
      { tx: 1, ty: 1 },
      { tx: 2, ty: 1 },
    ])
  })

  it('returns empty for a wall goal', () => {
    expect(findPath(grid, 1, 1, 0, 0)).toEqual([])
  })

  it('picks a walkable neighbour beside a blocked tile', () => {
    expect(nearestApproachTile(grid, 2, 2, tileCenter(1), tileCenter(1))).toEqual({ tx: 1, ty: 1 })
  })

  it('keeps a reachable walkable destination', () => {
    expect(nearestReachableStandTile(grid, 1, 1, 2, 1)).toEqual({ tx: 2, ty: 1 })
  })

  it('snaps a wall or out-of-bounds click to the nearest reachable stand tile', () => {
    expect(nearestReachableStandTile(grid, 1, 1, 0, 0)).toEqual({ tx: 1, ty: 1 })
    expect(nearestReachableStandTile(grid, 1, 1, 2, 2)).toEqual({ tx: 2, ty: 1 })
    expect(nearestReachableStandTile(grid, 1, 1, -3, 1)).toEqual({ tx: 1, ty: 1 })
    expect(nearestReachableStandTile(grid, 1, 1, 8, 1)).toEqual({ tx: 2, ty: 1 })
  })
})

describe('shelves and chunks', () => {
  it('detects proximity in tiles', () => {
    expect(isNearShelf(tileCenter(1), tileCenter(1), { id: 'shelf-1', tx: 1, ty: 1, height: 1 })).toBe(
      true,
    )
    expect(isNearShelf(tileCenter(12), tileCenter(12), { id: 'shelf-1', tx: 1, ty: 1, height: 1 })).toBe(
      false,
    )
  })

  it('maps tiles onto chunks', () => {
    expect(chunkIndex(33, 2, 32)).toEqual({ cx: 1, cy: 0, lx: 1, ly: 2 })
  })
})

describe('connectivity', () => {
  it('reports disconnected floor tiles', () => {
    const tiles = [
      TILE_FLOOR, TILE_WALL, TILE_FLOOR,
      TILE_WALL, TILE_WALL, TILE_WALL,
      TILE_FLOOR, TILE_WALL, TILE_FLOOR,
    ]
    expect(unreachableFloorTiles(tiles, 3, 3, 0, 0)).toEqual([
      { tx: 2, ty: 0 },
      { tx: 0, ty: 2 },
      { tx: 2, ty: 2 },
    ])
  })
})
