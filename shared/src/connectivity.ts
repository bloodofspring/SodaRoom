import { TILE_WALL } from './constants.ts'
import { inBounds, isWalkableTile } from './map.ts'

export const floodWalkable = (
  tiles: ArrayLike<number>,
  width: number,
  height: number,
  startTx: number,
  startTy: number,
) => {
  const seen = new Uint8Array(width * height)
  if (!inBounds(startTx, startTy, width, height)) {
    return seen
  }
  const start = startTy * width + startTx
  if (!isWalkableTile(tiles[start] ?? TILE_WALL)) {
    return seen
  }
  const stack = [start]
  seen[start] = 1
  while (stack.length > 0) {
    const index = stack.pop()
    if (index === undefined) {
      break
    }
    const tx = index % width
    const ty = Math.floor(index / width)
    const neighbors = [
      [tx + 1, ty],
      [tx - 1, ty],
      [tx, ty + 1],
      [tx, ty - 1],
    ] as const
    for (const [nx, ny] of neighbors) {
      if (!inBounds(nx, ny, width, height)) {
        continue
      }
      const next = ny * width + nx
      if (seen[next] || !isWalkableTile(tiles[next] ?? TILE_WALL)) {
        continue
      }
      seen[next] = 1
      stack.push(next)
    }
  }
  return seen
}

export const unreachableFloorTiles = (
  tiles: ArrayLike<number>,
  width: number,
  height: number,
  startTx: number,
  startTy: number,
) => {
  const seen = floodWalkable(tiles, width, height, startTx, startTy)
  const leftover: Array<{ tx: number; ty: number }> = []
  for (let ty = 0; ty < height; ty += 1) {
    for (let tx = 0; tx < width; tx += 1) {
      const index = ty * width + tx
      if (isWalkableTile(tiles[index] ?? TILE_WALL) && !seen[index]) {
        leftover.push({ tx, ty })
      }
    }
  }
  return leftover
}
