/** Capability id published by `sail.demo` activate (manifest `exports` key). */
export const SAIL_DEMO_MESSAGE_COUNT = "sail.demo.messageCount"

/**
 * Count of non-heartbeat bus messages observed while attached.
 * Independent of whether console logging is enabled.
 */
export type SailDemoMessageCount = {
  getCount(): number
  increment(): number
  reset(): void
}

export function createMessageCount(): SailDemoMessageCount {
  let count = 0
  return {
    getCount: () => count,
    increment: () => {
      count += 1
      return count
    },
    reset: () => {
      count = 0
    },
  }
}
