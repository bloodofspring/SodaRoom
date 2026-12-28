import {
  CHUNK_SIZE,
  DEFAULT_MAP_SEED,
  EDGE_SAFE_TILES,
  TILE_BUSH,
  TILE_CARPET,
  TILE_FLOOR,
  TILE_FOREST,
  TILE_GRASS,
  TILE_SHELF,
  TILE_SIZE,
  TILE_TREE,
  TILE_WALL,
  WORLD_TILES,
  chunkIndex,
  edgeDistanceTiles,
  floodWalkable,
  isWalkableTile,
  tileCenter,
  tileOffset,
  unreachableFloorTiles,
  type MapChunk,
  type MapManifest,
  type ShelfRecord,
} from '@sodoroom/shared'
import { mulberry32, randInt } from './rng.ts'
import { ROOM_TEMPLATES, parseTemplate } from './templates.ts'

export type GeneratedWorld = {
  manifest: MapManifest
  chunks: MapChunk[]
  shelves: ShelfRecord[]
  collision: number[]
}

type RoomBox = { x: number; y: number; w: number; h: number }
type RegionStyle = 'structured' | 'chaotic' | 'cheesy' | 'halls'

const setTile = (tiles: Uint8Array, width: number, tx: number, ty: number, kind: number) => {
  tiles[ty * width + tx] = kind
}

const carveFloor = (
  tiles: Uint8Array,
  width: number,
  height: number,
  tx: number,
  ty: number,
) => {
  if (tx <= 0 || ty <= 0 || tx >= width - 1 || ty >= height - 1) {
    return
  }
  const index = ty * width + tx
  const kind = tiles[index] ?? TILE_WALL
  if (kind === TILE_WALL) {
    tiles[index] = TILE_FLOOR
  }
  if (kind === TILE_TREE) {
    tiles[index] = TILE_FOREST
  }
  if (kind === TILE_BUSH || kind === TILE_GRASS || kind === TILE_CARPET) {
    tiles[index] = TILE_FLOOR
  }
}

const drunkWalk = (
  tiles: Uint8Array,
  width: number,
  height: number,
  fromTx: number,
  fromTy: number,
  toTx: number,
  toTy: number,
  rng: () => number,
) => {
  let tx = fromTx
  let ty = fromTy
  let guard = width * height
  while ((tx !== toTx || ty !== toTy) && guard > 0) {
    carveFloor(tiles, width, height, tx, ty)
    carveFloor(tiles, width, height, tx + 1, ty)
    carveFloor(tiles, width, height, tx, ty + 1)
    const preferX = rng() < 0.5
    if (preferX && tx !== toTx) {
      tx += tx < toTx ? 1 : -1
    } else if (ty !== toTy) {
      ty += ty < toTy ? 1 : -1
    } else if (tx !== toTx) {
      tx += tx < toTx ? 1 : -1
    }
    if (rng() < 0.08) {
      tx += randInt(rng, -1, 1)
      ty += randInt(rng, -1, 1)
      tx = Math.max(1, Math.min(width - 2, tx))
      ty = Math.max(1, Math.min(height - 2, ty))
    }
    guard -= 1
  }
  carveFloor(tiles, width, height, toTx, toTy)
}

const overlaps = (
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  pad: number,
) => ax < bx + bw + pad && ax + aw + pad > bx && ay < by + bh + pad && ay + ah + pad > by

const inRegion = (tx: number, ty: number, rx: number, ry: number, rw: number, rh: number) =>
  tx >= rx && ty >= ry && tx < rx + rw && ty < ry + rh

const stampRoom = (
  tiles: Uint8Array,
  width: number,
  ox: number,
  oy: number,
  parsed: ReturnType<typeof parseTemplate>,
) => {
  for (let ly = 0; ly < parsed.height; ly += 1) {
    for (let lx = 0; lx < parsed.width; lx += 1) {
      setTile(tiles, width, ox + lx, oy + ly, parsed.tiles[ly * parsed.width + lx] ?? TILE_WALL)
    }
  }
}

const fillRectFloor = (
  tiles: Uint8Array,
  width: number,
  x: number,
  y: number,
  w: number,
  h: number,
) => {
  for (let ty = y; ty < y + h; ty += 1) {
    for (let tx = x; tx < x + w; tx += 1) {
      const edge = tx === x || ty === y || tx === x + w - 1 || ty === y + h - 1
      setTile(tiles, width, tx, ty, edge ? TILE_WALL : TILE_FLOOR)
    }
  }
}

export const generateWorld = (seed = DEFAULT_MAP_SEED): GeneratedWorld => {
  const width = WORLD_TILES
  const height = WORLD_TILES
  const rng = mulberry32(seed)
  const tiles = new Uint8Array(width * height)
  const shelfHeights = new Uint8Array(width * height)
  tiles.fill(TILE_WALL)

  const rooms: RoomBox[] = []
  const centers: Array<{ tx: number; ty: number }> = []
  const styles: RegionStyle[] = ['structured', 'chaotic', 'cheesy', 'halls']
  const regionSize = 128
  const regionsX = Math.floor(width / regionSize)
  const regionsY = Math.floor(height / regionSize)
  const styleOrder = [...styles]
  for (let i = styleOrder.length - 1; i > 0; i -= 1) {
    const j = randInt(rng, 0, i)
    const current = styleOrder[i]
    const swap = styleOrder[j]
    if (current && swap) {
      styleOrder[i] = swap
      styleOrder[j] = current
    }
  }

  const rememberRoom = (room: RoomBox) => {
    rooms.push(room)
    centers.push({
      tx: room.x + Math.floor(room.w / 2),
      ty: room.y + Math.floor(room.h / 2),
    })
  }

  for (let ry = 0; ry < regionsY; ry += 1) {
    for (let rx = 0; rx < regionsX; rx += 1) {
      const style = styleOrder[(ry * regionsX + rx) % styleOrder.length] ?? 'chaotic'
      const originX = rx * regionSize
      const originY = ry * regionSize
      if (style === 'structured') {
        const roomW = 16
        const roomH = 12
        const gap = 8
        for (let gy = originY + 6; gy + roomH < originY + regionSize - 6; gy += roomH + gap) {
          for (let gx = originX + 6; gx + roomW < originX + regionSize - 6; gx += roomW + gap) {
            fillRectFloor(tiles, width, gx, gy, roomW, roomH)
            rememberRoom({ x: gx, y: gy, w: roomW, h: roomH })
            if (rng() < 0.7) {
              setTile(tiles, width, gx + 3, gy + 1, TILE_SHELF)
              shelfHeights[(gy + 1) * width + gx + 3] = randInt(rng, 1, 2)
            }
          }
        }
        for (let i = 1; i < centers.length; i += 1) {
          const from = centers[i - 1]
          const to = centers[i]
          if (!from || !to) {
            continue
          }
          if (
            inRegion(from.tx, from.ty, originX, originY, regionSize, regionSize) &&
            inRegion(to.tx, to.ty, originX, originY, regionSize, regionSize)
          ) {
            drunkWalk(tiles, width, height, from.tx, from.ty, to.tx, to.ty, rng)
          }
        }
        continue
      }

      if (style === 'halls') {
        const hallW = 28
        const hallH = 10
        for (let gy = originY + 8; gy + hallH < originY + regionSize - 8; gy += hallH + 10) {
          for (let gx = originX + 6; gx + hallW < originX + regionSize - 6; gx += hallW + 8) {
            fillRectFloor(tiles, width, gx, gy, hallW, hallH)
            rememberRoom({ x: gx, y: gy, w: hallW, h: hallH })
            let cursor = gx + 3
            while (cursor + 4 < gx + hallW - 2) {
              const len = randInt(rng, 4, 8)
              const rackHeight = randInt(rng, 2, 4)
              for (let i = 0; i < len && cursor + i < gx + hallW - 2; i += 1) {
                const tx = cursor + i
                if ((tiles[(gy + 1) * width + tx] ?? TILE_WALL) === TILE_FLOOR) {
                  setTile(tiles, width, tx, gy + 1, TILE_SHELF)
                  shelfHeights[(gy + 1) * width + tx] = rackHeight
                }
              }
              cursor += len + 1
            }
            cursor = gx + 3
            while (cursor + 4 < gx + hallW - 2) {
              const len = randInt(rng, 4, 8)
              const rackHeight = randInt(rng, 2, 4)
              for (let i = 0; i < len && cursor + i < gx + hallW - 2; i += 1) {
                const tx = cursor + i
                if ((tiles[(gy + hallH - 2) * width + tx] ?? TILE_WALL) === TILE_FLOOR) {
                  setTile(tiles, width, tx, gy + hallH - 2, TILE_SHELF)
                  shelfHeights[(gy + hallH - 2) * width + tx] = rackHeight
                }
              }
              cursor += len + 1
            }
          }
        }
        for (let i = 1; i < centers.length; i += 1) {
          const from = centers[i - 1]
          const to = centers[i]
          if (!from || !to) {
            continue
          }
          if (
            inRegion(from.tx, from.ty, originX, originY, regionSize, regionSize) &&
            inRegion(to.tx, to.ty, originX, originY, regionSize, regionSize)
          ) {
            drunkWalk(tiles, width, height, from.tx, from.ty, to.tx, to.ty, rng)
          }
        }
        continue
      }

      const attempts = style === 'cheesy' ? 90 : 70
      const regionRooms: RoomBox[] = []
      for (let i = 0; i < attempts; i += 1) {
        const template = ROOM_TEMPLATES[randInt(rng, 0, ROOM_TEMPLATES.length - 1)]
        if (!template) {
          continue
        }
        const parsed = parseTemplate(template)
        const ox = randInt(rng, originX + 2, originX + regionSize - parsed.width - 3)
        const oy = randInt(rng, originY + 2, originY + regionSize - parsed.height - 3)
        if (
          rooms.some((room) =>
            overlaps(ox, oy, parsed.width, parsed.height, room.x, room.y, room.w, room.h, 2),
          )
        ) {
          continue
        }
        stampRoom(tiles, width, ox, oy, parsed)
        const box = { x: ox, y: oy, w: parsed.width, h: parsed.height }
        regionRooms.push(box)
        rememberRoom(box)
        for (const shelf of parsed.shelves) {
          shelfHeights[(oy + shelf.ly) * width + ox + shelf.lx] = randInt(rng, 1, 2)
        }
      }
      for (let i = 1; i < regionRooms.length; i += 1) {
        const from = regionRooms[i - 1]
        const to = regionRooms[i]
        if (!from || !to) {
          continue
        }
        drunkWalk(
          tiles,
          width,
          height,
          from.x + Math.floor(from.w / 2),
          from.y + Math.floor(from.h / 2),
          to.x + Math.floor(to.w / 2),
          to.y + Math.floor(to.h / 2),
          rng,
        )
      }
      if (style === 'cheesy') {
        for (let i = 0; i < regionRooms.length; i += 1) {
          for (let j = i + 1; j < regionRooms.length; j += 1) {
            const a = regionRooms[i]
            const b = regionRooms[j]
            if (!a || !b) {
              continue
            }
            const ax = a.x + Math.floor(a.w / 2)
            const ay = a.y + Math.floor(a.h / 2)
            const bx = b.x + Math.floor(b.w / 2)
            const by = b.y + Math.floor(b.h / 2)
            if (Math.hypot(ax - bx, ay - by) < 36 && rng() < 0.55) {
              drunkWalk(tiles, width, height, ax, ay, bx, by, rng)
            }
          }
        }
      }
    }
  }

  centers.sort((left, right) => left.tx + left.ty - (right.tx + right.ty))
  for (let i = 1; i < centers.length; i += 1) {
    const from = centers[i - 1]
    const to = centers[i]
    if (!from || !to) {
      continue
    }
    drunkWalk(tiles, width, height, from.tx, from.ty, to.tx, to.ty, rng)
  }

  type ForestKind = 'circle' | 'ellipse' | 'blob' | 'capsule' | 'kidney' | 'rounded'
  const forestKinds: ForestKind[] = ['circle', 'ellipse', 'blob', 'capsule', 'kidney', 'rounded']
  const wells = 16
  const wellCenters: Array<{ tx: number; ty: number; span: number }> = []
  const inForestShape = (
    tx: number,
    ty: number,
    cx: number,
    cy: number,
    kind: ForestKind,
    rx: number,
    ry: number,
    extra: number,
  ) => {
    const dx = tx - cx
    const dy = ty - cy
    if (kind === 'circle') {
      return Math.hypot(dx, dy) <= rx + extra
    }
    if (kind === 'ellipse') {
      return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1 + extra * 0.08
    }
    if (kind === 'capsule') {
      const half = Math.max(rx, ry)
      const alongX = rx >= ry
      const px = alongX ? Math.max(-half, Math.min(half, dx)) : 0
      const py = alongX ? 0 : Math.max(-half, Math.min(half, dy))
      return Math.hypot(dx - px, dy - py) <= Math.min(rx, ry) + extra
    }
    if (kind === 'blob') {
      const lobes = [
        { x: cx, y: cy, r: rx },
        { x: cx + Math.round(rx * 0.55), y: cy - Math.round(ry * 0.25), r: Math.max(3, ry - 1) },
        { x: cx - Math.round(rx * 0.4), y: cy + Math.round(ry * 0.45), r: Math.max(3, rx - 2) },
      ]
      return lobes.some((lobe) => Math.hypot(tx - lobe.x, ty - lobe.y) <= lobe.r + extra)
    }
    if (kind === 'kidney') {
      const inBody = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1 + extra * 0.08
      const bite = Math.hypot(tx - (cx + Math.round(rx * 0.45)), ty - cy) < Math.max(3, ry * 0.7)
      return inBody && !bite
    }
    const nx = Math.abs(dx) / rx
    const ny = Math.abs(dy) / ry
    const corner = Math.max(0, nx - 0.62) ** 2 + Math.max(0, ny - 0.62) ** 2
    return nx <= 1 + extra * 0.05 && ny <= 1 + extra * 0.05 && corner <= 0.2
  }

  for (let i = 0; i < wells; i += 1) {
    const kind = forestKinds[i % forestKinds.length] ?? 'circle'
    const rx = kind === 'ellipse' || kind === 'capsule' ? randInt(rng, 8, 13) : randInt(rng, 6, 10)
    const ry = kind === 'ellipse' || kind === 'capsule' ? randInt(rng, 4, 7) : randInt(rng, 6, 10)
    const span = Math.max(rx, ry) + (kind === 'blob' ? 4 : 1)
    const cx = randInt(rng, span + 3, width - span - 4)
    const cy = randInt(rng, span + 3, height - span - 4)
    if (wellCenters.some((well) => Math.hypot(well.tx - cx, well.ty - cy) < well.span + span + 4)) {
      continue
    }
    for (let ty = cy - span; ty <= cy + span; ty += 1) {
      for (let tx = cx - span; tx <= cx + span; tx += 1) {
        if (tx <= 1 || ty <= 1 || tx >= width - 2 || ty >= height - 2) {
          continue
        }
        const wobble =
          Math.sin(tx * 0.21 + ty * 0.17 + i) * 2.1 +
          Math.cos(tx * 0.13 - ty * 0.27 - i * 0.6) * 1.8 +
          (rng() - 0.5) * 3.2
        if (!inForestShape(tx, ty, cx, cy, kind, rx, ry, wobble)) {
          continue
        }
        const index = ty * width + tx
        if ((tiles[index] ?? TILE_WALL) === TILE_SHELF) {
          continue
        }
        tiles[index] = TILE_FOREST
      }
    }
    for (let ty = cy - span; ty <= cy + span; ty += 1) {
      for (let tx = cx - span; tx <= cx + span; tx += 1) {
        const index = ty * width + tx
        if ((tiles[index] ?? TILE_WALL) !== TILE_FOREST) {
          continue
        }
        if (tx === cx && ty === cy) {
          continue
        }
        if (rng() < 0.16) {
          tiles[index] = TILE_TREE
        } else if (rng() < 0.1) {
          tiles[index] = TILE_BUSH
        }
      }
    }
    wellCenters.push({ tx: cx, ty: cy, span })
  }

  const wild = (kind: number) =>
    kind === TILE_FOREST || kind === TILE_TREE || kind === TILE_BUSH || kind === TILE_GRASS
  const growable = (kind: number) =>
    kind === TILE_WALL || kind === TILE_FLOOR || kind === TILE_CARPET || kind === TILE_GRASS
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const
  for (let pass = 0; pass < 5; pass += 1) {
    const next = Uint8Array.from(tiles)
    for (let ty = 2; ty < height - 2; ty += 1) {
      for (let tx = 2; tx < width - 2; tx += 1) {
        const index = ty * width + tx
        const kind = tiles[index] ?? TILE_WALL
        if (kind === TILE_SHELF || kind === TILE_TREE) {
          continue
        }
        let near = 0
        for (const [dx, dy] of dirs) {
          if (wild(tiles[(ty + dy) * width + tx + dx] ?? TILE_WALL)) {
            near += 1
          }
        }
        const grit = rng()
        if (wild(kind)) {
          if (near <= 2 && grit < 0.42) {
            next[index] = grit < 0.18 ? TILE_BUSH : TILE_GRASS
          }
          continue
        }
        if (!growable(kind)) {
          continue
        }
        if (near >= 4 && grit < 0.7) {
          next[index] = grit < 0.22 ? TILE_BUSH : TILE_FOREST
        } else if (near >= 2 && grit < 0.38) {
          next[index] = grit < 0.16 ? TILE_FOREST : grit < 0.28 ? TILE_BUSH : TILE_GRASS
        } else if (near === 1 && grit < 0.2) {
          next[index] = grit < 0.08 ? TILE_BUSH : TILE_GRASS
        }
      }
    }
    tiles.set(next)
  }
  for (let ty = 2; ty < height - 2; ty += 1) {
    for (let tx = 2; tx < width - 2; tx += 1) {
      const index = ty * width + tx
      if ((tiles[index] ?? TILE_WALL) !== TILE_FOREST) {
        continue
      }
      const fringe =
        !wild(tiles[index - 1] ?? TILE_WALL) ||
        !wild(tiles[index + 1] ?? TILE_WALL) ||
        !wild(tiles[index - width] ?? TILE_WALL) ||
        !wild(tiles[index + width] ?? TILE_WALL)
      if (fringe && rng() < 0.46) {
        tiles[index] = rng() < 0.62 ? TILE_BUSH : TILE_TREE
      } else if (!fringe && rng() < 0.08) {
        tiles[index] = TILE_TREE
      }
    }
  }
  for (let ty = 1; ty < height - 1; ty += 1) {
    for (let tx = 1; tx < width - 1; tx += 1) {
      const index = ty * width + tx
      if ((tiles[index] ?? TILE_WALL) !== TILE_TREE) {
        continue
      }
      const nearTreeWild = [
        tiles[index - 1],
        tiles[index + 1],
        tiles[index - width],
        tiles[index + width],
      ].some((kind) => kind === TILE_FOREST || kind === TILE_TREE || kind === TILE_BUSH)
      if (!nearTreeWild) {
        tiles[index] = TILE_FOREST
      }
    }
  }

  const placeRack = (
    room: RoomBox,
    horizontal: boolean,
    tyOrTx: number,
  ) => {
    const span = horizontal ? room.w : room.h
    if (span < 8) {
      return
    }
    const len = randInt(rng, 5, Math.min(8, span - 3))
    const rackHeight = randInt(rng, 2, 4)
    if (horizontal) {
      const tx0 = room.x + 2
      for (let i = 0; i < len; i += 1) {
        const tx = tx0 + i
        if ((tiles[tyOrTx * width + tx] ?? TILE_WALL) === TILE_FLOOR) {
          setTile(tiles, width, tx, tyOrTx, TILE_SHELF)
          shelfHeights[tyOrTx * width + tx] = rackHeight
        }
      }
      return
    }
    const ty0 = room.y + 2
    for (let i = 0; i < len; i += 1) {
      const ty = ty0 + i
      if ((tiles[ty * width + tyOrTx] ?? TILE_WALL) === TILE_FLOOR) {
        setTile(tiles, width, tyOrTx, ty, TILE_SHELF)
        shelfHeights[ty * width + tyOrTx] = rackHeight
      }
    }
  }

  const spawnRoom = rooms[0]
  for (const room of rooms) {
    if (room === spawnRoom) {
      continue
    }
    if (room.w >= 8) {
      placeRack(room, true, room.y + 1)
      if (room.h >= 10) {
        placeRack(room, true, room.y + room.h - 2)
      }
    }
    if (room.h >= 8) {
      placeRack(room, false, room.x + 1)
      if (room.w >= 10) {
        placeRack(room, false, room.x + room.w - 2)
      }
    }
    if (rng() < 0.4) {
      const gx = randInt(rng, room.x + 2, room.x + room.w - 3)
      const gy = randInt(rng, room.y + 2, room.y + room.h - 3)
      for (let ty = gy - 1; ty <= gy + 1; ty += 1) {
        for (let tx = gx - 1; tx <= gx + 1; tx += 1) {
          if (tx <= room.x + 1 || ty <= room.y + 1 || tx >= room.x + room.w - 2 || ty >= room.y + room.h - 2) {
            continue
          }
          if ((tiles[ty * width + tx] ?? TILE_WALL) === TILE_FLOOR && rng() < 0.7) {
            setTile(tiles, width, tx, ty, TILE_GRASS)
          }
        }
      }
    }
    for (let ty = room.y + 2; ty < room.y + room.h - 2; ty += 1) {
      for (let tx = room.x + 2; tx < room.x + room.w - 2; tx += 1) {
        const index = ty * width + tx
        if ((tiles[index] ?? TILE_WALL) !== TILE_FLOOR) {
          continue
        }
        const nearBush =
          (tiles[index - 1] ?? TILE_WALL) === TILE_BUSH ||
          (tiles[index + 1] ?? TILE_WALL) === TILE_BUSH ||
          (tiles[index - width] ?? TILE_WALL) === TILE_BUSH ||
          (tiles[index + width] ?? TILE_WALL) === TILE_BUSH
        if (rng() < (nearBush ? 0.28 : 0.03)) {
          tiles[index] = TILE_BUSH
        }
      }
    }
  }

  const spawnCenter = centers[0] ?? { tx: Math.floor(width / 2), ty: Math.floor(height / 2) }
  let spawnTx = spawnCenter.tx
  let spawnTy = spawnCenter.ty
  if ((tiles[spawnTy * width + spawnTx] ?? TILE_WALL) !== TILE_FLOOR) {
    for (let ty = 1; ty < height - 1; ty += 1) {
      for (let tx = 1; tx < width - 1; tx += 1) {
        if ((tiles[ty * width + tx] ?? TILE_WALL) === TILE_FLOOR) {
          spawnTx = tx
          spawnTy = ty
          ty = height
          break
        }
      }
    }
  }

  const nearestReachable = (tx: number, ty: number) => {
    const seen = floodWalkable(tiles, width, height, spawnTx, spawnTy)
    let best = { tx: spawnTx, ty: spawnTy }
    let bestDist = Number.POSITIVE_INFINITY
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (!seen[y * width + x]) {
          continue
        }
        const dist = Math.hypot(x - tx, y - ty)
        if (dist < bestDist) {
          bestDist = dist
          best = { tx: x, ty: y }
        }
      }
    }
    return best
  }

  for (const well of wellCenters) {
    const from = nearestReachable(well.tx, well.ty)
    drunkWalk(tiles, width, height, from.tx, from.ty, well.tx, well.ty, rng)
  }

  const punchShelfBottlenecks = () => {
    let opened = 0
    while (opened < 4000) {
      const seen = floodWalkable(tiles, width, height, spawnTx, spawnTy)
      let punched = false
      for (let ty = 1; ty < height - 1 && !punched; ty += 1) {
        for (let tx = 1; tx < width - 1; tx += 1) {
          if ((tiles[ty * width + tx] ?? TILE_WALL) !== TILE_SHELF) {
            continue
          }
          let touchesReachable = false
          let touchesUnreachable = false
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const) {
            const nx = tx + dx
            const ny = ty + dy
            const kind = tiles[ny * width + nx] ?? TILE_WALL
            if (!isWalkableTile(kind)) {
              continue
            }
            if (seen[ny * width + nx]) {
              touchesReachable = true
            } else {
              touchesUnreachable = true
            }
          }
          if (touchesReachable && touchesUnreachable) {
            setTile(tiles, width, tx, ty, TILE_FLOOR)
            shelfHeights[ty * width + tx] = 0
            punched = true
            break
          }
        }
      }
      if (!punched) {
        return
      }
      opened += 1
    }
  }

  punchShelfBottlenecks()

  let leftover = unreachableFloorTiles(tiles, width, height, spawnTx, spawnTy)
  let safety = 0
  const stuck = new Set<string>()
  while (leftover.length > 0 && safety < 800) {
    const target =
      leftover.find((tile) => !stuck.has(`${tile.tx},${tile.ty}`)) ?? leftover[0]
    if (!target) {
      break
    }
    const before = leftover.length
    const from = nearestReachable(target.tx, target.ty)
    drunkWalk(tiles, width, height, from.tx, from.ty, target.tx, target.ty, rng)
    leftover = unreachableFloorTiles(tiles, width, height, spawnTx, spawnTy)
    if (leftover.length >= before) {
      stuck.add(`${target.tx},${target.ty}`)
    }
    safety += 1
  }

  punchShelfBottlenecks()

  const isForestBush = (tx: number, ty: number) =>
    (tiles[ty * width + tx + 1] ?? TILE_WALL) === TILE_FOREST ||
    (tiles[ty * width + tx - 1] ?? TILE_WALL) === TILE_FOREST ||
    (tiles[(ty + 1) * width + tx] ?? TILE_WALL) === TILE_FOREST ||
    (tiles[(ty - 1) * width + tx] ?? TILE_WALL) === TILE_FOREST

  const dungeonCoverage = () => {
    let walk = 0
    let carpets = 0
    for (let ty = 1; ty < height - 1; ty += 1) {
      for (let tx = 1; tx < width - 1; tx += 1) {
        const kind = tiles[ty * width + tx] ?? TILE_WALL
        if (kind === TILE_CARPET) {
          carpets += 1
          walk += 1
          continue
        }
        if (kind === TILE_FLOOR || kind === TILE_GRASS) {
          walk += 1
          continue
        }
        if (kind === TILE_BUSH && !isForestBush(tx, ty)) {
          walk += 1
        }
      }
    }
    return { walk, carpets, ratio: walk === 0 ? 0 : carpets / walk }
  }

  for (const room of rooms) {
    for (let ty = room.y + 1; ty < room.y + room.h - 1; ty += 1) {
      for (let tx = room.x + 1; tx < room.x + room.w - 1; tx += 1) {
        if ((tiles[ty * width + tx] ?? TILE_WALL) === TILE_FLOOR) {
          setTile(tiles, width, tx, ty, TILE_CARPET)
        }
      }
    }
  }

  let shelfTiles = 0
  for (const kind of tiles) {
    if (kind === TILE_SHELF) {
      shelfTiles += 1
    }
  }

  let cover = dungeonCoverage()
  let carpetPasses = 0
  while ((cover.ratio < 0.45 || cover.carpets < shelfTiles * 4) && carpetPasses < 24) {
    carpetPasses += 1
    let painted = 0
    for (let ty = 1; ty < height - 1; ty += 1) {
      for (let tx = 1; tx < width - 1; tx += 1) {
        if ((tiles[ty * width + tx] ?? TILE_WALL) !== TILE_FLOOR) {
          continue
        }
        const nearCarpet =
          (tiles[ty * width + tx + 1] ?? TILE_WALL) === TILE_CARPET ||
          (tiles[ty * width + tx - 1] ?? TILE_WALL) === TILE_CARPET ||
          (tiles[(ty + 1) * width + tx] ?? TILE_WALL) === TILE_CARPET ||
          (tiles[(ty - 1) * width + tx] ?? TILE_WALL) === TILE_CARPET
        if (!nearCarpet) {
          continue
        }
        setTile(tiles, width, tx, ty, TILE_CARPET)
        painted += 1
      }
    }
    if (painted === 0) {
      for (let ty = 1; ty < height - 1; ty += 1) {
        for (let tx = 1; tx < width - 1; tx += 1) {
          if ((tiles[ty * width + tx] ?? TILE_WALL) === TILE_FLOOR) {
            setTile(tiles, width, tx, ty, TILE_CARPET)
          }
        }
      }
      break
    }
    cover = dungeonCoverage()
  }

  if ((tiles[spawnTy * width + spawnTx] ?? TILE_WALL) === TILE_CARPET) {
    setTile(tiles, width, spawnTx, spawnTy, TILE_FLOOR)
  }
  const spawnDist = edgeDistanceTiles(
    tileCenter(spawnTx),
    tileCenter(spawnTy),
    width,
    height,
  )
  if (
    (tiles[spawnTy * width + spawnTx] ?? TILE_WALL) !== TILE_FLOOR ||
    spawnDist < EDGE_SAFE_TILES
  ) {
    let best = Number.POSITIVE_INFINITY
    for (let ty = 1; ty < height - 1; ty += 1) {
      for (let tx = 1; tx < width - 1; tx += 1) {
        if ((tiles[ty * width + tx] ?? TILE_WALL) !== TILE_FLOOR) {
          continue
        }
        const dist = Math.hypot(tx - spawnCenter.tx, ty - spawnCenter.ty)
        if (
          dist >= best ||
          edgeDistanceTiles(tileCenter(tx), tileCenter(ty), width, height) < EDGE_SAFE_TILES
        ) {
          continue
        }
        best = dist
        spawnTx = tx
        spawnTy = ty
      }
    }
  }

  const shelves: ShelfRecord[] = []
  for (let ty = 0; ty < height; ty += 1) {
    for (let tx = 0; tx < width; tx += 1) {
      if (tiles[ty * width + tx] === TILE_SHELF) {
        shelves.push({
          id: `shelf-${shelves.length + 1}`,
          tx,
          ty,
          height: shelfHeights[ty * width + tx] || 1,
        })
      }
    }
  }

  const chunkCountX = Math.ceil(width / CHUNK_SIZE)
  const chunkCountY = Math.ceil(height / CHUNK_SIZE)
  const chunks: MapChunk[] = []
  for (let cy = 0; cy < chunkCountY; cy += 1) {
    for (let cx = 0; cx < chunkCountX; cx += 1) {
      const chunkTiles = new Array<number>(CHUNK_SIZE * CHUNK_SIZE).fill(TILE_WALL)
      for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
        for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
          const tx = cx * CHUNK_SIZE + lx
          const ty = cy * CHUNK_SIZE + ly
          if (tx < width && ty < height) {
            chunkTiles[tileOffset(lx, ly)] = tiles[ty * width + tx] ?? TILE_WALL
          }
        }
      }
      chunks.push({ cx, cy, tiles: chunkTiles })
    }
  }

  return {
    manifest: {
      seed,
      width,
      height,
      tileSize: TILE_SIZE,
      chunkSize: CHUNK_SIZE,
      spawnTx,
      spawnTy,
      chunkCountX,
      chunkCountY,
    },
    chunks,
    shelves,
    collision: Array.from(tiles),
  }
}

export const chunkFileName = (cx: number, cy: number) => `chunk-${cx}-${cy}.json`

export const readChunkTile = (chunk: MapChunk, tx: number, ty: number) => {
  const { lx, ly } = chunkIndex(tx, ty)
  return chunk.tiles[tileOffset(lx, ly)] ?? TILE_WALL
}
