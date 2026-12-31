import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_MAP_SEED } from '@sodoroom/shared'
import { chunkFileName, generateWorld } from './generate.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const outDir = path.join(root, 'data/map')

const seedArg = process.argv[2]
const seed = seedArg ? Number(seedArg) : DEFAULT_MAP_SEED

const world = generateWorld(Number.isFinite(seed) ? seed : DEFAULT_MAP_SEED)

await rm(path.join(outDir, 'chunks'), { recursive: true, force: true })
await mkdir(path.join(outDir, 'chunks'), { recursive: true })
await writeFile(path.join(outDir, 'manifest.json'), `${JSON.stringify(world.manifest, null, 2)}\n`)
await writeFile(path.join(outDir, 'shelves.json'), `${JSON.stringify(world.shelves, null, 2)}\n`)
await writeFile(
  path.join(outDir, 'collision.json'),
  `${JSON.stringify({ width: world.manifest.width, height: world.manifest.height, tiles: world.collision })}\n`,
)

for (const chunk of world.chunks) {
  await writeFile(
    path.join(outDir, 'chunks', chunkFileName(chunk.cx, chunk.cy)),
    `${JSON.stringify(chunk)}\n`,
  )
}

console.log(
  `Wrote map seed=${world.manifest.seed} spawn=${world.manifest.spawnTx},${world.manifest.spawnTy} shelves=${world.shelves.length}`,
)
