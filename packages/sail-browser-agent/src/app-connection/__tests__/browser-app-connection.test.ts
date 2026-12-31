import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test"
import { BrowserAppConnection } from "../browser-app-connection"
import { noopLogger } from "../../logging/logger"

function createMockWindowEnv() {
  const listeners = new Map<string, Set<(event: MessageEvent) => void>>()
  const mockWindow = {
    addEventListener: vi.fn((type: string, listener: (event: MessageEvent) => void) => {
      let set = listeners.get(type)
      if (!set) {
        set = new Set()
        listeners.set(type, set)
      }
      set.add(listener)
    }),
    removeEventListener: vi.fn((type: string, listener: (event: MessageEvent) => void) => {
      listeners.get(type)?.delete(listener)
    }),
    dispatchMessage(event: MessageEvent) {
      for (const listener of listeners.get("message") ?? []) {
        listener(event)
      }
    },
  }
  vi.stubGlobal("window", mockWindow)
  return mockWindow
}

function createWcp1HelloEvent(options: {
  connectionAttemptUuid: string
  origin?: string
  fdc3Version?: string
  postMessage?: (message: unknown, targetOrigin: string, transfer?: Transferable[]) => void
}): MessageEvent {
  const sourceWindow = {
    postMessage: options.postMessage ?? vi.fn(),
  } as unknown as Window

  return {
    data: {
      type: "WCP1Hello",
      meta: {
        connectionAttemptUuid: options.connectionAttemptUuid,
        timestamp: new Date().toISOString(),
      },
      payload: {
        fdc3Version: options.fdc3Version ?? "2.2",
        intentResolver: false,
        channelSelector: false,
      },
    },
    origin: options.origin ?? "https://app.example.com",
    source: sourceWindow,
  } as unknown as MessageEvent
}

describe("BrowserAppConnection lifecycle", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("rolls back temp connection and transport if WCP3Handshake postMessage throws", () => {
    const mockWindow = createMockWindowEnv()
    const connection = new BrowserAppConnection({
      fdc3Version: "3.0",
      logger: noopLogger,
      handshakeTimeout: 5000,
    })

    const handshakeFailed = vi.fn()
    const teardown = vi.fn()
    connection.on("handshakeFailed", handshakeFailed)
    connection.setOnInstanceTeardown(teardown)
    connection.start()

    mockWindow.dispatchMessage(
      createWcp1HelloEvent({
        connectionAttemptUuid: "attempt-throw",
        postMessage: () => {
          throw new Error("Target window closed")
        },
      }),
    )

    expect(handshakeFailed).toHaveBeenCalledTimes(1)
    expect(handshakeFailed.mock.calls[0]?.[0]).toBeInstanceOf(Error)
    expect(handshakeFailed.mock.calls[0]?.[1]).toBe("attempt-throw")
    expect(teardown).not.toHaveBeenCalled()
    expect(connection.getConnections()).toEqual([])
    expect(connection.connectionRegistry.messagePortTransports.size).toBe(0)
    expect(connection.connectionRegistry.transportToInstanceId.size).toBe(0)

    connection.stop()
  })

  it("cancels pending handshake timeout when WCP4 validation completes", () => {
    const mockWindow = createMockWindowEnv()
    const connection = new BrowserAppConnection({
      fdc3Version: "3.0",
      logger: noopLogger,
      handshakeTimeout: 5000,
    })

    const handshakeFailed = vi.fn()
    connection.on("handshakeFailed", handshakeFailed)
    connection.start()

    mockWindow.dispatchMessage(
      createWcp1HelloEvent({
        connectionAttemptUuid: "attempt-ok",
      }),
    )

    connection.updateConnectionMetadata("temp-attempt-ok", "validated-1", "my-app")

    vi.advanceTimersByTime(6000)

    expect(handshakeFailed).not.toHaveBeenCalled()
    expect(connection.getConnection("validated-1")?.appId).toBe("my-app")

    connection.stop()
  })

  it("cancels pending handshake timeouts and rejects pending intent resolutions on stop()", async () => {
    const mockWindow = createMockWindowEnv()
    const connection = new BrowserAppConnection({
      fdc3Version: "3.0",
      logger: noopLogger,
      handshakeTimeout: 5000,
      intentResolutionTimeout: 30000,
    })

    const handshakeFailed = vi.fn()
    connection.on("handshakeFailed", handshakeFailed)
    connection.start()

    mockWindow.dispatchMessage(
      createWcp1HelloEvent({
        connectionAttemptUuid: "attempt-stop",
      }),
    )

    const resolutionPromise = connection.requestIntentResolution({
      requestId: "req-1",
      intent: "ViewChart",
      context: { type: "fdc3.instrument" },
      handlers: [],
    })

    connection.stop()

    await expect(resolutionPromise).rejects.toThrow("BrowserAppConnection stopped")

    vi.advanceTimersByTime(10000)
    expect(handshakeFailed).not.toHaveBeenCalled()
    expect(connection.getIsStarted()).toBe(false)
    expect(connection.getConnections()).toEqual([])
  })
})
