import { describe, it, expect, vi } from "vite-plus/test"
import type { IntentResolutionRequest, SailDesktopAgent } from "@finos/sail-browser-agent"
import { createIntentResolverStore } from "../../stores/intent-resolver-store"

function createMockAgent(connectedIds: string[]) {
  let requestListener: ((request: IntentResolutionRequest) => void) | undefined
  let disconnectListener: ((instanceId: string) => void) | undefined
  const select = vi.fn()
  const cancel = vi.fn()

  const agent = {
    apps: {
      getConnection: vi.fn((id: string) =>
        connectedIds.includes(id) ? { instanceId: id } : undefined,
      ),
      onDisconnect: vi.fn((cb: (instanceId: string) => void) => {
        disconnectListener = cb
        return () => {}
      }),
    },
    intentResolver: {
      onRequest: vi.fn((cb: (request: IntentResolutionRequest) => void) => {
        requestListener = cb
        return () => {}
      }),
      select,
      cancel,
    },
  } as unknown as SailDesktopAgent

  return {
    agent,
    select,
    cancel,
    emitRequest: (req: IntentResolutionRequest) => requestListener?.(req),
    emitDisconnect: (id: string) => disconnectListener?.(id),
  }
}

describe("createIntentResolverStore", () => {
  it("filters disconnected running handlers on request and prunes handlers on disconnect", () => {
    const mock = createMockAgent(["live-1"])
    const store = createIntentResolverStore(mock.agent)

    mock.emitRequest({
      requestId: "req-1",
      intent: "ViewChart",
      context: { type: "fdc3.instrument" },
      handlers: [
        {
          app: { appId: "app1" },
          intent: { name: "ViewChart" },
          instanceId: "live-1",
          isRunning: true,
        },
        {
          app: { appId: "app2" },
          intent: { name: "ViewChart" },
          instanceId: "dead-1",
          isRunning: true,
        },
        { app: { appId: "app3" }, intent: { name: "ViewChart" }, isRunning: false },
      ],
    })

    expect(store.getState().isOpen).toBe(true)
    expect(store.getState().handlers.map(h => h.appId)).toEqual(["app1", "app3"])

    mock.emitDisconnect("live-1")
    expect(store.getState().handlers.map(h => h.appId)).toEqual(["app3"])
  })

  it("selectHandler and cancel forward to agent and reset state", () => {
    const mock = createMockAgent(["live-1"])
    const store = createIntentResolverStore(mock.agent)

    // No-op when no active request
    store.getState().selectHandler({ appId: "app1", isRunning: false })
    store.getState().cancel()
    expect(mock.select).not.toHaveBeenCalled()
    expect(mock.cancel).not.toHaveBeenCalled()

    mock.emitRequest({
      requestId: "req-2",
      intent: "ViewQuote",
      context: { type: "fdc3.instrument" },
      handlers: [
        {
          app: { appId: "quoteApp", name: "Quote" },
          intent: { name: "ViewQuote" },
          isRunning: false,
        },
      ],
    })

    store.getState().selectHandler(store.getState().handlers[0]!)
    expect(mock.select).toHaveBeenCalledWith(
      "req-2",
      expect.objectContaining({
        app: { appId: "quoteApp", name: "Quote" },
        intent: { name: "ViewQuote", displayName: "ViewQuote" },
      }),
    )
    expect(store.getState().isOpen).toBe(false)

    mock.emitRequest({
      requestId: "req-3",
      intent: "ViewQuote",
      context: { type: "fdc3.instrument" },
      handlers: [],
    })
    store.getState().cancel()
    expect(mock.cancel).toHaveBeenCalledWith("req-3")
    expect(store.getState().isOpen).toBe(false)
  })
})
