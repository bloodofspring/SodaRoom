import { INTERACT_TILES, TILE_SIZE } from './constants.ts'
import { distanceTiles } from './collision.ts'
import type { ShelfRecord } from './map.ts'

export const shelfWorldCenter = (shelf: ShelfRecord) => ({
  x: shelf.tx * TILE_SIZE + TILE_SIZE / 2,
  y: shelf.ty * TILE_SIZE + TILE_SIZE / 2,
})

export const isNearShelf = (
  playerX: number,
  playerY: number,
  shelf: ShelfRecord,
) => {
  const center = shelfWorldCenter(shelf)
  return distanceTiles(playerX, playerY, center.x, center.y) <= INTERACT_TILES
}

export const canEditBook = (authorBrowserId: string, browserId: string) =>
  authorBrowserId === browserId
