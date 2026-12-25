'use client'

import { Lang, ThemeProvider, configure } from '@gravity-ui/uikit'
import { type ReactNode } from 'react'

import { SessionBootstrap } from '@/components/SessionBootstrap'
import { StoreProvider } from '@/components/StoreProvider'

// Built-in kit strings (pagination, dialog chrome) follow the Russian UI.
// eslint-disable-next-line unicorn/no-top-level-side-effects -- one-time kit configuration
configure({ lang: Lang.Ru, fallbackLang: Lang.En })

export const Providers = ({ children }: { children: ReactNode }) => (
  <StoreProvider>
    <ThemeProvider theme="light">
      <SessionBootstrap>{children}</SessionBootstrap>
    </ThemeProvider>
  </StoreProvider>
)
