import type { ClientMessage, ServerMessage } from '@sodoroom/shared'

type Handler = (message: ServerMessage) => void

export class Net {
  private socket: WebSocket | null = null
  private readonly handlers = new Set<Handler>()
  private lastWelcome: ServerMessage | null = null
  private lastSnapshot: ServerMessage | null = null

  connect() {
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
    this.socket = new WebSocket(`${protocol}://${location.host}/ws`)
    this.socket.addEventListener('message', (event) => {
      const parsed = JSON.parse(String(event.data)) as ServerMessage
      if (parsed.type === 'welcome') {
        this.lastWelcome = parsed
      }
      if (parsed.type === 'snapshot') {
        this.lastSnapshot = parsed
      }
      for (const handler of this.handlers) {
        handler(parsed)
      }
    })
    return new Promise<void>((resolve, reject) => {
      this.socket?.addEventListener('open', () => resolve(), { once: true })
      this.socket?.addEventListener('error', () => reject(new Error('ws')), { once: true })
    })
  }

  on(handler: Handler) {
    this.handlers.add(handler)
    if (this.lastWelcome) {
      handler(this.lastWelcome)
    }
    if (this.lastSnapshot) {
      handler(this.lastSnapshot)
    }
    return () => this.handlers.delete(handler)
  }

  waitWelcome() {
    return new Promise<Extract<ServerMessage, { type: 'welcome' }>>((resolve) => {
      const off = this.on((message) => {
        if (message.type === 'welcome') {
          off()
          resolve(message)
        }
      })
    })
  }

  send(message: ClientMessage) {
    this.socket?.send(JSON.stringify(message))
  }
}
