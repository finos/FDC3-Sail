import { describe, it, expect, vi } from "vite-plus/test"
import { render, screen, fireEvent, act } from "@testing-library/react"
import type { IntentResolutionRequest, SailDesktopAgent } from "@finos/sail-browser-agent"
import { SailDesktopAgentProvider } from "../../contexts/SailDesktopAgentContext"
import { IntentResolverDialog } from "../../components/intent-resolver/IntentResolverDialog"

function createMockAgent() {
  let requestListener: ((request: IntentResolutionRequest) => void) | undefined
  const select = vi.fn()
  const cancel = vi.fn()

  const agent = {
    apps: {
      onConnect: vi.fn(() => () => {}),
      onDisconnect: vi.fn(() => () => {}),
      onHandshakeFailure: vi.fn(() => () => {}),
      getConnection: vi.fn(() => ({ instanceId: "inst-1" })),
    },
    channels: {
      onAppChannelChange: vi.fn(() => () => {}),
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
    emitRequest(request: IntentResolutionRequest) {
      requestListener?.(request)
    },
  }
}

describe("IntentResolverDialog", () => {
  it("renders handlers, falls back cleanly when appIcon errors, and resolves on selection", () => {
    const mock = createMockAgent()
    render(
      <SailDesktopAgentProvider agent={mock.agent}>
        <IntentResolverDialog />
      </SailDesktopAgentProvider>,
    )

    act(() => {
      mock.emitRequest({
        requestId: "req-1",
        intent: "ViewChart",
        context: { type: "fdc3.instrument" },
        handlers: [
          {
            app: {
              appId: "chart-app",
              name: "Chart Pro",
              icons: [{ src: "https://example.com/broken.png" }],
            },
            intent: { name: "ViewChart" },
            instanceId: "inst-1",
            isRunning: true,
          },
          {
            app: { appId: "chart-app", name: "Chart Pro" },
            intent: { name: "ViewChart" },
            isRunning: false,
          },
        ],
      })
    })

    expect(screen.getByText("Select Application")).toBeTruthy()
    expect(screen.getByText("Running instance")).toBeTruthy()
    expect(screen.getByText("Will launch app")).toBeTruthy()

    const img = document.querySelector("img")
    expect(img).not.toBeNull()
    fireEvent.error(img!)
    expect(document.querySelector("img")).toBeNull()

    const buttons = screen.getAllByRole("button")
    expect(buttons[0]?.getAttribute("type")).toBe("button")
    fireEvent.click(buttons[0]!)
    expect(mock.select).toHaveBeenCalledWith(
      "req-1",
      expect.objectContaining({
        instanceId: "inst-1",
        isRunning: true,
      }),
    )
  })

  it("cancels intent resolution when Cancel button is clicked", () => {
    const mock = createMockAgent()
    render(
      <SailDesktopAgentProvider agent={mock.agent}>
        <IntentResolverDialog />
      </SailDesktopAgentProvider>,
    )

    act(() => {
      mock.emitRequest({
        requestId: "req-2",
        intent: "ViewNews",
        context: { type: "fdc3.instrument" },
        handlers: [],
      })
    })

    expect(screen.getByText("No applications available to handle this intent.")).toBeTruthy()
    const cancelBtn = screen.getByRole("button", { name: "Cancel" })
    expect(cancelBtn.getAttribute("type")).toBe("button")
    fireEvent.click(cancelBtn)
    expect(mock.cancel).toHaveBeenCalledWith("req-2")
  })
})
