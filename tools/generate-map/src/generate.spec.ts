import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  TILE_BUSH,
  TILE_CARPET,
  TILE_FLOOR,
  TILE_FOREST,
  TILE_GRASS,
  TILE_SHELF,
  TILE_TREE,
  unreachableFloorTiles,
  type MapManifest,
  type ShelfRecord,
} from '@sodoroom/shared'
import { generateWorld } from './generate.ts'

const mapDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data/map')

describe('generateWorld', () => {
  it('builds a connected walkable world with shelves for a fixed seed', () => {
    const world = generateWorld(20261227)
    expect(world.manifest.width).toBe(256)
    expect(world.shelves.length).toBeGreaterThan(0)
    expect(world.collision.includes(TILE_FOREST)).toBe(true)
    expect(world.collision.includes(TILE_TREE)).toBe(true)
    expect(world.collision.includes(TILE_BUSH)).toBe(true)
    expect(world.collision.includes(TILE_CARPET)).toBe(true)
    expect(world.collision.includes(TILE_GRASS)).toBe(true)
    expect(world.manifest.tileSize).toBe(32)
    for (let ty = 1; ty < 255; ty += 1) {
      for (let tx = 1; tx < 255; tx += 1) {
        if (world.collision[ty * 256 + tx] !== TILE_TREE) {
          continue
        }
        const nearWild = [
          world.collision[ty * 256 + tx + 1],
          world.collision[ty * 256 + tx - 1],
          world.collision[(ty + 1) * 256 + tx],
          world.collision[(ty - 1) * 256 + tx],
        ].some((kind) => kind === TILE_FOREST || kind === TILE_TREE || kind === TILE_BUSH)
        expect(nearWild).toBe(true)
      }
    }
    expect(world.shelves.some((shelf) => shelf.height >= 3)).toBe(true)
    const byTile = new Set(world.shelves.map((shelf) => `${shelf.tx},${shelf.ty}`))
    const hasRack = world.shelves.some((shelf) => {
      let run = 1
      for (let step = 1; step < 8; step += 1) {
        if (!byTile.has(`${shelf.tx + step},${shelf.ty}`)) {
          break
        }
        run += 1
      }
      return run >= 4
    })
    expect(hasRack).toBe(true)
    expect(world.collision.includes(TILE_SHELF)).toBe(true)
    expect(world.collision[world.manifest.spawnTy * 256 + world.manifest.spawnTx]).toBe(
      TILE_FLOOR,
    )
    expect(
      unreachableFloorTiles(
        world.collision,
        256,
        256,
        world.manifest.spawnTx,
        world.manifest.spawnTy,
      ),
    ).toEqual([])
  })

  it('is deterministic for the same seed', () => {
    const a = generateWorld(42)
    const b = generateWorld(42)
    expect(a.manifest).toEqual(b.manifest)
    expect(a.shelves).toEqual(b.shelves)
  })

  it('matches the committed manifest and shelf count', () => {
    const world = generateWorld(20261227)
    const manifest = JSON.parse(
      readFileSync(path.join(mapDir, 'manifest.json'), 'utf8'),
    ) as MapManifest
    const shelves = JSON.parse(
      readFileSync(path.join(mapDir, 'shelves.json'), 'utf8'),
    ) as ShelfRecord[]
    expect(world.manifest).toEqual(manifest)
    expect(world.shelves).toHaveLength(shelves.length)
    expect(world.shelves).toEqual(shelves)
  })
})
