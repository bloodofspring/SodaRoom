'use client'

import { type ReactNode, use } from 'react'

async function initMocksIfEnabled(): Promise<void> {
  if (typeof window === 'undefined' || process.env.NEXT_PUBLIC_IS_API_MOCKING_ENABLED !== '1') {
    return
  }

  const msw = await import('../__mocks__')
  await msw.initBrowserMocks()
}

const mockingEnabledPromise = initMocksIfEnabled()

export const MSWProvider = ({ children }: { children: ReactNode }) => {
  use(mockingEnabledPromise)

  return children
}
