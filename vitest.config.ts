import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: [
      'shared/src/**/*.spec.ts',
      'server/src/**/*.spec.ts',
      'client/src/**/*.spec.ts',
      'tools/generate-map/src/**/*.spec.ts',
    ],
    testTimeout: 240_000,
  },
})
