import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import path from 'node:path'
import { clientDist, mapDir } from './paths.ts'

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

const sendFile = (res: ServerResponse, filePath: string) => {
  const ext = path.extname(filePath)
  res.writeHead(200, { 'content-type': MIME[ext] ?? 'application/octet-stream' })
  createReadStream(filePath).pipe(res)
}

const safeJoin = (root: string, requestPath: string) => {
  const resolved = path.normalize(path.join(root, requestPath))
  if (!resolved.startsWith(root)) {
    return null
  }
  return resolved
}

export const createHttpServer = () =>
  createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (url.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end('ok')
      return
    }

    if (url.pathname.startsWith('/map/')) {
      const filePath = safeJoin(mapDir, url.pathname.slice('/map/'.length))
      if (!filePath || !existsSync(filePath) || !statSync(filePath).isFile()) {
        res.writeHead(404)
        res.end('not found')
        return
      }
      sendFile(res, filePath)
      return
    }

    const relative = url.pathname === '/' ? '/index.html' : url.pathname
    const filePath = safeJoin(clientDist, relative)
    if (filePath && existsSync(filePath) && statSync(filePath).isFile()) {
      sendFile(res, filePath)
      return
    }

    const indexPath = path.join(clientDist, 'index.html')
    if (existsSync(indexPath)) {
      sendFile(res, indexPath)
      return
    }

    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('SodaRoom server is running. Start the Vite client in development.')
  })
