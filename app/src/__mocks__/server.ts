import { setupServer } from 'msw/node'

import { resetMockDb } from './fixtures/mockDb'
import { handlers } from './handlers'

export const server = setupServer(...handlers)

/**
Legacy entry point kept for the existing example test.
*/
export const initServerMocks = async (): Promise<void> => {
  server.listen({ onUnhandledFrame: 'warn' })
}

/**
Per-suite reset: request handlers and the in-memory mock database.
*/
export const resetServerMocks = (): void => {
  server.resetHandlers()
  resetMockDb()
}

export const closeServerMocks = (): void => {
  server.close()
}
