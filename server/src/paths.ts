import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

export const repoRoot = path.resolve(here, '../..')
export const mapDir = path.join(repoRoot, 'data/map')
export const dbPath = process.env.SODOROOM_DB ?? path.join(repoRoot, 'data/sodoroom.sqlite')
export const clientDist = path.join(repoRoot, 'client/dist')
export const port = Number(process.env.PORT ?? 3000)
