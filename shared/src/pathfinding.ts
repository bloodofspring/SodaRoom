import { isWalkableTile, inBounds } from './map.ts'
import { tileAt, type CollisionGrid } from './collision.ts'

type Node = { tx: number; ty: number; g: number; f: number }

const keyOf = (tx: number, ty: number) => `${tx},${ty}`

const heuristic = (ax: number, ay: number, bx: number, by: number) =>
  Math.abs(ax - bx) + Math.abs(ay - by)

export const findPath = (
  grid: CollisionGrid,
  startTx: number,
  startTy: number,
  goalTx: number,
  goalTy: number,
): Array<{ tx: number; ty: number }> => {
  if (!inBounds(goalTx, goalTy, grid.width, grid.height)) {
    return []
  }
  if (!isWalkableTile(tileAt(grid, goalTx, goalTy))) {
    return []
  }
  if (startTx === goalTx && startTy === goalTy) {
    return [{ tx: startTx, ty: startTy }]
  }

  const open: Node[] = [
    { tx: startTx, ty: startTy, g: 0, f: heuristic(startTx, startTy, goalTx, goalTy) },
  ]
  const cameFrom = new Map<string, string>()
  const bestG = new Map<string, number>([[keyOf(startTx, startTy), 0]])
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f)
    const current = open.shift()
    if (!current) {
      break
    }
    if (current.tx === goalTx && current.ty === goalTy) {
      const path: Array<{ tx: number; ty: number }> = []
      let cursor = keyOf(current.tx, current.ty)
      while (cursor) {
        const [tx, ty] = cursor.split(',').map(Number)
        path.push({ tx: tx ?? 0, ty: ty ?? 0 })
        const prev = cameFrom.get(cursor)
        if (!prev) {
          break
        }
        cursor = prev
      }
      return path.reverse()
    }

    for (const [dx, dy] of dirs) {
      const nx = current.tx + dx
      const ny = current.ty + dy
      if (!inBounds(nx, ny, grid.width, grid.height)) {
        continue
      }
      if (!isWalkableTile(tileAt(grid, nx, ny))) {
        continue
      }
      const nextKey = keyOf(nx, ny)
      const g = current.g + 1
      const known = bestG.get(nextKey)
      if (known !== undefined && g >= known) {
        continue
      }
      bestG.set(nextKey, g)
      cameFrom.set(nextKey, keyOf(current.tx, current.ty))
      open.push({
        tx: nx,
        ty: ny,
        g,
        f: g + heuristic(nx, ny, goalTx, goalTy),
      })
    }
  }

  return []
}
