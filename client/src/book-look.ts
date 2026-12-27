const PALETTE = ['#8b3a3a', '#3d5a80', '#3f6b4a', '#7a5a2b', '#5a3d6e', '#8a4b2f', '#2f5d62']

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

export const layoutRowTilts = (ids: string[]) => {
  const total = ids.length
  const tilts = ids.map((id, index) => {
    const hash = hashId(`${id}:${index}`)
    if (hash % 3 !== 0) {
      return 0
    }
    return hash % 2 === 0 ? 1 : -1
  })
  if (total <= 1) {
    return tilts.map(() => 0)
  }
  if ((tilts[0] ?? 0) < 0) {
    tilts[0] = 1
  }
  if ((tilts[total - 1] ?? 0) > 0) {
    tilts[total - 1] = -1
  }
  for (let index = 0; index < total - 1; index += 1) {
    const current = tilts[index] ?? 0
    const next = tilts[index + 1] ?? 0
    if (current === 0 || next === 0 || current === next) {
      continue
    }
    tilts[index + 1] = current
    if (index + 1 === total - 1 && current > 0) {
      tilts[index] = -1
      tilts[index + 1] = -1
    }
  }
  if ((tilts[0] ?? 0) < 0) {
    tilts[0] = 0
  }
  if ((tilts[total - 1] ?? 0) > 0) {
    tilts[total - 1] = 0
  }
  return tilts.map((lean, index) => {
    if (lean === 0) {
      return 0
    }
    return lean * (index === 0 || index === total - 1 ? 12 : 10)
  })
}
