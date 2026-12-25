/* eslint-disable max-classes-per-file -- minimal DOM API polyfills for Jest */
import '@testing-library/jest-dom'
import { setImmediate as nodeSetImmediate, clearImmediate as nodeClearImmediate } from 'timers'
import { TextDecoder, TextEncoder } from 'util'
import { BroadcastChannel } from 'worker_threads'

import { ReadableStream, TransformStream, WritableStream } from 'web-streams-polyfill'

// `jest-fixed-jsdom` keeps the Node web globals MSW needs; only fill true gaps.
Object.assign(globalThis, {
  TextEncoder: globalThis.TextEncoder ?? TextEncoder,
  TextDecoder: globalThis.TextDecoder ?? TextDecoder,
  ReadableStream: globalThis.ReadableStream ?? ReadableStream,
  TransformStream: globalThis.TransformStream ?? TransformStream,
  WritableStream: globalThis.WritableStream ?? WritableStream,
  BroadcastChannel: globalThis.BroadcastChannel ?? BroadcastChannel,
  setImmediate: globalThis.setImmediate ?? nodeSetImmediate,
  clearImmediate: globalThis.clearImmediate ?? nodeClearImmediate,
})

if (!('ResizeObserver' in globalThis)) {
  class MockResizeObserver {
    observe() {}

    unobserve() {}

    disconnect() {}
  }

  Object.defineProperty(globalThis, 'ResizeObserver', {
    writable: true,
    configurable: true,
    value: MockResizeObserver,
  })
}

if (!('matchMedia' in globalThis)) {
  Object.defineProperty(globalThis, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}

if (!('IntersectionObserver' in globalThis)) {
  class MockIntersectionObserver {
    observe() {}

    unobserve() {}

    disconnect() {}

    takeRecords() {
      return []
    }
  }

  Object.defineProperty(globalThis, 'IntersectionObserver', {
    writable: true,
    configurable: true,
    value: MockIntersectionObserver,
  })
}
