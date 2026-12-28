import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MAP_SEED,
  TILE_BUSH,
  TILE_CARPET,
  TILE_FLOOR,
  TILE_FOREST,
  TILE_GRASS,
  TILE_SHELF,
  TILE_TREE,
  EDGE_SAFE_TILES,
  TILE_WALL,
  edgeDistanceTiles,
  tileCenter,
  unreachableFloorTiles,
  type MapManifest,
  type ShelfRecord,
} from '@sodoroom/shared'
import { generateWorld } from './generate.ts'

const mapDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data/map')

describe('generateWorld', () => {
  it('builds a connected walkable world with shelves for a fixed seed', () => {
    const world = generateWorld(DEFAULT_MAP_SEED)
    expect(world.manifest.width).toBe(512)
    expect(world.manifest.height).toBe(512)
    expect(world.shelves.length).toBeGreaterThan(0)
    expect(world.collision.includes(TILE_FOREST)).toBe(true)
    expect(world.collision.includes(TILE_TREE)).toBe(true)
    expect(world.collision.includes(TILE_BUSH)).toBe(true)
    expect(world.collision.includes(TILE_CARPET)).toBe(true)
    expect(world.collision.includes(TILE_GRASS)).toBe(true)
    expect(world.manifest.tileSize).toBe(32)
    for (let ty = 1; ty < world.manifest.height - 1; ty += 1) {
      for (let tx = 1; tx < world.manifest.width - 1; tx += 1) {
        if (world.collision[ty * world.manifest.width + tx] !== TILE_TREE) {
          continue
        }
        const nearWild = [
          world.collision[ty * world.manifest.width + tx + 1],
          world.collision[ty * world.manifest.width + tx - 1],
          world.collision[(ty + 1) * world.manifest.width + tx],
          world.collision[(ty - 1) * world.manifest.width + tx],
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
    let dungeonWalk = 0
    let carpets = 0
    for (let ty = 1; ty < world.manifest.height - 1; ty += 1) {
      for (let tx = 1; tx < world.manifest.width - 1; tx += 1) {
        const kind = world.collision[ty * world.manifest.width + tx] ?? TILE_WALL
        if (kind === TILE_CARPET) {
          carpets += 1
          dungeonWalk += 1
          continue
        }
        if (kind === TILE_FLOOR || kind === TILE_GRASS) {
          dungeonWalk += 1
          continue
        }
        if (kind !== TILE_BUSH) {
          continue
        }
        const forestBush = [
          world.collision[ty * world.manifest.width + tx + 1],
          world.collision[ty * world.manifest.width + tx - 1],
          world.collision[(ty + 1) * world.manifest.width + tx],
          world.collision[(ty - 1) * world.manifest.width + tx],
        ].some((near) => near === TILE_FOREST)
        if (!forestBush) {
          dungeonWalk += 1
        }
      }
    }
    expect(carpets / dungeonWalk).toBeGreaterThan(0.4)
    expect(carpets).toBeGreaterThan(world.shelves.length * 3)
    const seen = new Uint8Array(world.manifest.width * world.manifest.height)
    const shapes: Array<{ aspect: number; fill: number }> = []
    for (let ty = 1; ty < world.manifest.height - 1; ty += 1) {
      for (let tx = 1; tx < world.manifest.width - 1; tx += 1) {
        const start = ty * world.manifest.width + tx
        const startKind = world.collision[start]
        if (
          seen[start] ||
          (startKind !== TILE_FOREST && startKind !== TILE_TREE && startKind !== TILE_BUSH)
        ) {
          continue
        }
        const stack = [{ tx, ty }]
        seen[start] = 1
        let minX = tx
        let maxX = tx
        let minY = ty
        let maxY = ty
        let area = 0
        while (stack.length > 0) {
          const cell = stack.pop()
          if (!cell) {
            continue
          }
          area += 1
          minX = Math.min(minX, cell.tx)
          maxX = Math.max(maxX, cell.tx)
          minY = Math.min(minY, cell.ty)
          maxY = Math.max(maxY, cell.ty)
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const) {
            const nx = cell.tx + dx
            const ny = cell.ty + dy
            if (nx < 1 || ny < 1 || nx > world.manifest.width - 2 || ny > world.manifest.height - 2) {
              continue
            }
            const index = ny * world.manifest.width + nx
            const kind = world.collision[index]
            if (
              seen[index] ||
              (kind !== TILE_FOREST && kind !== TILE_TREE && kind !== TILE_BUSH)
            ) {
              continue
            }
            seen[index] = 1
            stack.push({ tx: nx, ty: ny })
          }
        }
        if (area < 20) {
          continue
        }
        const boxW = maxX - minX + 1
        const boxH = maxY - minY + 1
        shapes.push({
          aspect: Math.max(boxW, boxH) / Math.min(boxW, boxH),
          fill: area / (boxW * boxH),
        })
      }
    }
    expect(shapes.some((shape) => shape.aspect >= 1.35 || shape.fill <= 0.68)).toBe(true)
    let longestStraight = 0
    for (let ty = 2; ty < world.manifest.height - 2; ty += 1) {
      let run = 0
      for (let tx = 2; tx < world.manifest.width - 2; tx += 1) {
        const kind = world.collision[ty * world.manifest.width + tx] ?? TILE_WALL
        const wild =
          kind === TILE_FOREST || kind === TILE_TREE || kind === TILE_BUSH || kind === TILE_GRASS
        const north = world.collision[(ty - 1) * world.manifest.width + tx] ?? TILE_WALL
        const northWild =
          north === TILE_FOREST || north === TILE_TREE || north === TILE_BUSH || north === TILE_GRASS
        if (wild && !northWild) {
          run += 1
          longestStraight = Math.max(longestStraight, run)
        } else {
          run = 0
        }
      }
    }
    expect(longestStraight).toBeLessThan(12)
    expect(world.collision[world.manifest.spawnTy * world.manifest.width + world.manifest.spawnTx]).toBe(
      TILE_FLOOR,
    )
    expect(
      edgeDistanceTiles(
        tileCenter(world.manifest.spawnTx),
        tileCenter(world.manifest.spawnTy),
        world.manifest.width,
        world.manifest.height,
      ),
    ).toBeGreaterThanOrEqual(EDGE_SAFE_TILES)
    expect(
      unreachableFloorTiles(
        world.collision,
        world.manifest.width,
        world.manifest.height,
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
    const world = generateWorld(DEFAULT_MAP_SEED)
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
