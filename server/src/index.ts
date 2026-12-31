import { WebSocketServer } from 'ws'
import { WS_MAX_BYTES } from '@sodoroom/shared'
import { openBooksStore } from './books-store.ts'
import { createHttpServer } from './http.ts'
import { loadMap } from './map-store.ts'
import { port } from './paths.ts'
import { World } from './world.ts'

const map = await loadMap()
const books = openBooksStore()
const world = new World(map, books)
world.start()

const server = createHttpServer()
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: WS_MAX_BYTES })

wss.on('connection', (socket) => {
  world.attach(socket)
})

server.listen(port, () => {
  console.log(`SodaRoom listening on ${port}`)
})

const shutdown = () => {
  world.stop()
  wss.close()
  server.close()
  books.close()
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
