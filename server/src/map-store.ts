import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { shelfHeight, type CollisionGrid, type MapManifest, type ShelfRecord } from '@sodoroom/shared'
import { mapDir } from './paths.ts'

export type LoadedMap = {
  manifest: MapManifest
  shelves: ShelfRecord[]
  grid: CollisionGrid
  shelfById: Map<string, ShelfRecord>
}

export const loadMap = async (): Promise<LoadedMap> => {
  const manifest = JSON.parse(
    await readFile(path.join(mapDir, 'manifest.json'), 'utf8'),
  ) as MapManifest
  const shelves = (
    JSON.parse(await readFile(path.join(mapDir, 'shelves.json'), 'utf8')) as ShelfRecord[]
  ).map((shelf) => ({ ...shelf, height: shelfHeight(shelf) }))
  const collision = JSON.parse(
    await readFile(path.join(mapDir, 'collision.json'), 'utf8'),
  ) as { width: number; height: number; tiles: number[] }

  return {
    manifest,
    shelves,
    grid: {
      width: collision.width,
      height: collision.height,
      tiles: collision.tiles,
    },
    shelfById: new Map(shelves.map((shelf) => [shelf.id, shelf])),
  }
}
