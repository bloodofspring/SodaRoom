import { isWalkableTile, inBounds } from './map.ts'
import { tileAt, type CollisionGrid } from './collision.ts'

type Node = { tx: number; ty: number; g: number; f: number }

const keyOf = (tx: number, ty: number) => `${tx},${ty}`

const heuristic = (ax: number, ay: number, bx: number, by: number) => {
  const dx = Math.abs(ax - bx)
  const dy = Math.abs(ay - by)
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy)
}

const walkable = (grid: CollisionGrid, tx: number, ty: number) =>
  inBounds(tx, ty, grid.width, grid.height) && isWalkableTile(tileAt(grid, tx, ty))

const STEP_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const

const canStep = (grid: CollisionGrid, tx: number, ty: number, dx: number, dy: number) => {
  const nx = tx + dx
  const ny = ty + dy
  if (!walkable(grid, nx, ny)) {
    return false
  }
  if (dx !== 0 && dy !== 0 && (!walkable(grid, tx + dx, ty) || !walkable(grid, tx, ty + dy))) {
    return false
  }
  return true
}

export const nearestReachableStandTile = (
  grid: CollisionGrid,
  startTx: number,
  startTy: number,
  goalTx: number,
  goalTy: number,
): { tx: number; ty: number } | null => {
  if (!walkable(grid, startTx, startTy)) {
    return null
  }

  const seen = new Set<string>([keyOf(startTx, startTy)])
  const queue: Array<{ tx: number; ty: number }> = [{ tx: startTx, ty: startTy }]
  let best = { tx: startTx, ty: startTy }
  let bestDist = (startTx - goalTx) ** 2 + (startTy - goalTy) ** 2

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) {
      break
    }
    if (current.tx === goalTx && current.ty === goalTy) {
      return current
    }
    const dist = (current.tx - goalTx) ** 2 + (current.ty - goalTy) ** 2
    if (
      dist < bestDist ||
      (dist === bestDist && (current.ty < best.ty || (current.ty === best.ty && current.tx < best.tx)))
    ) {
      best = current
      bestDist = dist
    }
    for (const [dx, dy] of STEP_DIRS) {
      if (!canStep(grid, current.tx, current.ty, dx, dy)) {
        continue
      }
      const nx = current.tx + dx
      const ny = current.ty + dy
      const key = keyOf(nx, ny)
      if (seen.has(key)) {
        continue
      }
      seen.add(key)
      queue.push({ tx: nx, ty: ny })
    }
  }

  return best
}

export const findPath = (
  grid: CollisionGrid,
  startTx: number,
  startTy: number,
  goalTx: number,
  goalTy: number,
): Array<{ tx: number; ty: number }> => {
  if (!walkable(grid, goalTx, goalTy)) {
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
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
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

    for (const [dx, dy, cost] of dirs) {
      const nx = current.tx + dx
      const ny = current.ty + dy
      if (!walkable(grid, nx, ny)) {
        continue
      }
      if (dx !== 0 && dy !== 0 && (!walkable(grid, current.tx + dx, current.ty) || !walkable(grid, current.tx, current.ty + dy))) {
        continue
      }
      const nextKey = keyOf(nx, ny)
      const g = current.g + cost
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
