import {
  CHUNK_WINDOW,
  shelfHeight,
  type CollisionGrid,
  type MapChunk,
  type MapManifest,
  type ShelfRecord,
} from '@sodoroom/shared'

const chunkKey = (cx: number, cy: number) => `${cx},${cy}`

export class MapLoader {
  manifest: MapManifest | null = null
  shelves: ShelfRecord[] = []
  grid: CollisionGrid | null = null
  readonly chunks = new Map<string, MapChunk>()

  async loadIndex() {
    const [manifest, shelves, collision] = await Promise.all([
      fetch('/map/manifest.json').then((res) => res.json() as Promise<MapManifest>),
      fetch('/map/shelves.json').then((res) => res.json() as Promise<ShelfRecord[]>),
      fetch('/map/collision.json').then(
        (res) => res.json() as Promise<{ width: number; height: number; tiles: number[] }>,
      ),
    ])
    this.manifest = manifest
    this.shelves = shelves.map((shelf) => ({ ...shelf, height: shelfHeight(shelf) }))
    this.grid = collision
  }

  async ensureAround(tx: number, ty: number) {
    if (!this.manifest) {
      return
    }
    const cx = Math.floor(tx / this.manifest.chunkSize)
    const cy = Math.floor(ty / this.manifest.chunkSize)
    const needed = new Set<string>()
    const jobs: Array<Promise<void>> = []
    for (let y = cy - CHUNK_WINDOW; y <= cy + CHUNK_WINDOW; y += 1) {
      for (let x = cx - CHUNK_WINDOW; x <= cx + CHUNK_WINDOW; x += 1) {
        if (x < 0 || y < 0 || x >= this.manifest.chunkCountX || y >= this.manifest.chunkCountY) {
          continue
        }
        const key = chunkKey(x, y)
        needed.add(key)
        if (!this.chunks.has(key)) {
          jobs.push(this.loadChunk(x, y))
        }
      }
    }
    await Promise.all(jobs)
    for (const key of [...this.chunks.keys()]) {
      if (!needed.has(key)) {
        this.chunks.delete(key)
      }
    }
  }

  private async loadChunk(cx: number, cy: number) {
    const chunk = (await fetch(`/map/chunks/chunk-${cx}-${cy}.json`).then((res) =>
      res.json(),
    )) as MapChunk
    this.chunks.set(chunkKey(cx, cy), chunk)
  }
}
