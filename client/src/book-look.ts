const PALETTE = ['#8b3a3a', '#3d5a80', '#3f6b4a', '#7a5a2b', '#5a3d6e', '#8a4b2f', '#2f5d62']

export type ShelfBookBox = {
  id: string
  width: number
}

// Matches .spine height so the rotated corner box uses the same span as the drawn book.
export const SPINE_HEIGHT = 180

const rotatePoint = (x: number, y: number, originX: number, originY: number, degrees: number) => {
  const radians = (degrees * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const dx = x - originX
  const dy = y - originY
  return {
    x: originX + dx * cos - dy * sin,
    y: originY + dx * sin + dy * cos,
  }
}

export const bookFootprint = (width: number, tiltDeg: number) => {
  if (tiltDeg === 0) {
    return { slotWidth: width, offsetX: 0 }
  }
  const originX = tiltDeg < 0 ? 0 : width
  const corners = [
    rotatePoint(0, 0, originX, SPINE_HEIGHT, tiltDeg),
    rotatePoint(width, 0, originX, SPINE_HEIGHT, tiltDeg),
    rotatePoint(0, SPINE_HEIGHT, originX, SPINE_HEIGHT, tiltDeg),
    rotatePoint(width, SPINE_HEIGHT, originX, SPINE_HEIGHT, tiltDeg),
  ]
  const minX = Math.min(...corners.map((corner) => corner.x))
  const maxX = Math.max(...corners.map((corner) => corner.x))
  const left = Math.floor(minX)
  const right = Math.ceil(maxX)
  return {
    slotWidth: right - left,
    offsetX: left === 0 ? 0 : -left,
  }
}

export const hashId = (value: string) => {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export const bookWidth = (id: string, chars: number) => {
  const hash = hashId(id)
  const bulk = 1 - Math.exp(-Math.max(chars, 1) / 900)
  const jitter = (hash % 7) - 3
  return Math.round(22 + bulk * 28 + jitter)
}

export const bookColor = (id: string) => PALETTE[hashId(id) % PALETTE.length] ?? PALETTE[0]

export const bookPattern = (id: string) => hashId(`${id}:pattern`) % 6

const leanDegrees = (dir: number, supportWidth: number) => {
  if (dir === 0) {
    return 0
  }
  const shift = Math.max(5, Math.min(11, Math.round(supportWidth * 0.35)))
  const degrees = Math.round((Math.asin(Math.min(0.2, shift / SPINE_HEIGHT)) * 180) / Math.PI)
  return dir * Math.max(3, degrees)
}

export const layoutRowTilts = (books: ShelfBookBox[]) => {
  const total = books.length
  const lean = books.map(() => 0)
  if (total === 0) {
    return lean
  }

  let index = 0
  while (index < total) {
    const hash = hashId(`${books[index]?.id ?? ''}:${index}`)
    const prev = lean[index - 1] ?? 0
    if (hash % 5 === 0 && index + 1 < total && prev <= 0) {
      const run = Math.min(total - index, 1 + (hash % 3))
      for (let offset = 0; offset < run; offset += 1) {
        lean[index + offset] = -1
      }
      index += run
      continue
    }
    if (hash % 5 === 1 && index + 1 < total && prev >= 0) {
      lean[index] = 1
      lean[index + 1] = 0
      index += 2
      continue
    }
    lean[index] = 0
    index += 1
  }

  if ((lean[total - 1] ?? 0) > 0) {
    lean[total - 1] = total > 1 ? -1 : 0
  }
  if ((lean[0] ?? 0) > 0 && total === 1) {
    lean[0] = 0
  }

  for (let bookIndex = 0; bookIndex < total - 1; bookIndex += 1) {
    if ((lean[bookIndex] ?? 0) < 0 && (lean[bookIndex + 1] ?? 0) > 0) {
      lean[bookIndex + 1] = 0
    }
    if ((lean[bookIndex] ?? 0) > 0) {
      lean[bookIndex + 1] = 0
    }
  }

  return lean.map((dir, bookIndex) => {
    if (dir === 0) {
      return 0
    }
    const supportWidth =
      dir < 0
        ? (books[bookIndex - 1]?.width ?? books[bookIndex]?.width ?? 22)
        : (books[bookIndex + 1]?.width ?? books[bookIndex]?.width ?? 22)
    return leanDegrees(dir, supportWidth)
  })
}
