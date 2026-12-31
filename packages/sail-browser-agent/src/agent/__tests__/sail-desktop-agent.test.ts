import { describe, it, expect, vi, afterEach } from "vite-plus/test"
import { State } from "@finos/sail-headless-agent"
import { SailDesktopAgent } from "../sail-desktop-agent"
import type { AgentAppConnection } from "../../app-connection/types"
import type { DirectoryApp } from "../../app-directory/types"
import type { AppLauncher } from "../../host-contracts/app-launcher"

function createStubAppConnection(): AgentAppConnection {
  return {
    start: vi.fn(),
    stop: vi.fn(),
    onAppMessage: vi.fn(),
    setOnInstanceTeardown: vi.fn(),
    connectionRegistry: {
      sendToAppInstance: vi.fn(),
    },
    getConnection: vi.fn(),
    getConnections: vi.fn(() => []),
    pruneAppConnection: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
  }
}

const TEST_APP: DirectoryApp = {
  appId: "test-app",
  name: "Test App",
  title: "Test App",
  type: "web",
  details: { url: "https://example.com/app" },
}

describe("SailDesktopAgent lifecycle", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("cleans up the pre-registered Pending instance and host window when apps.open launch fails", async () => {
    let capturedInstanceId = ""
    const appLauncher: AppLauncher = {
      launch: vi.fn((request, _metadata) => {
        capturedInstanceId = request.app.instanceId ?? ""
        return Promise.reject(new Error("Popup blocked"))
      }),
    }

    const agent = new SailDesktopAgent({
      apps: [TEST_APP],
      appLauncher,
      appConnection: createStubAppConnection(),
      heartbeatEnabled: false,
    })

    const fakeWindow = {} as Window
    vi.spyOn(agent, "createUUID").mockReturnValue("minted-fail-id")
    agent.registerHostWindow(fakeWindow, "minted-fail-id")

    await expect(agent.apps.open("test-app")).rejects.toThrow("Popup blocked")

    expect(capturedInstanceId).toBe("minted-fail-id")
    expect(agent.apps.getInstances()).toEqual([])
    expect(await agent.getAllApps()).toEqual([])
    expect(agent.findHostWindow("minted-fail-id")).toBeUndefined()
  })

  it("cleans up the pre-registered Pending instance when AbstractFDC3ServerInstance.open fails", async () => {
    const appLauncher: AppLauncher = {
      launch: vi.fn(() => Promise.reject(new Error("Launch rejected"))),
    }

    const agent = new SailDesktopAgent({
      apps: [TEST_APP],
      appLauncher,
      appConnection: createStubAppConnection(),
      heartbeatEnabled: false,
    })

    await expect(agent.open("test-app")).rejects.toThrow("Launch rejected")
    expect(await agent.getAllApps()).toEqual([])
    expect(agent.apps.getInstances()).toEqual([])
  })

  it("drops the superseded Pending instance when appLauncher.launch returns a different instanceId", async () => {
    const appLauncher: AppLauncher = {
      launch: vi.fn(() => Promise.resolve({ appId: "test-app", instanceId: "launcher-id" })),
    }

    const agent = new SailDesktopAgent({
      apps: [TEST_APP],
      appLauncher,
      appConnection: createStubAppConnection(),
      heartbeatEnabled: false,
    })

    vi.spyOn(agent, "createUUID").mockReturnValue("pre-minted-id")

    const opened = await agent.apps.open("test-app")

    expect(opened).toEqual({ appId: "test-app", instanceId: "launcher-id" })
    expect(agent.getInstanceDetails("pre-minted-id")).toBeUndefined()
    expect(agent.getInstanceDetails("launcher-id")?.state).toBe(State.Pending)
    expect(agent.apps.getInstances()).toHaveLength(1)
  })

  it("drops the superseded Pending instance when server open() returns a different instanceId", async () => {
    const appLauncher: AppLauncher = {
      launch: vi.fn(() => Promise.resolve({ appId: "test-app", instanceId: "custom-server-id" })),
    }

    const agent = new SailDesktopAgent({
      apps: [TEST_APP],
      appLauncher,
      appConnection: createStubAppConnection(),
      heartbeatEnabled: false,
    })

    vi.spyOn(agent, "createUUID").mockReturnValue("pre-minted-server-id")

    const openedId = await agent.open("test-app")

    expect(openedId).toBe("custom-server-id")
    expect(agent.getInstanceDetails("pre-minted-server-id")).toBeUndefined()
    expect(agent.getInstanceDetails("custom-server-id")?.state).toBe(State.Pending)
  })

  it("keeps the Pending instance when appLauncher.launch uses the pre-minted instanceId", async () => {
    const appLauncher: AppLauncher = {
      launch: vi.fn(request =>
        Promise.resolve({ appId: request.app.appId, instanceId: request.app.instanceId }),
      ),
    }

    const agent = new SailDesktopAgent({
      apps: [TEST_APP],
      appLauncher,
      appConnection: createStubAppConnection(),
      heartbeatEnabled: false,
    })

    vi.spyOn(agent, "createUUID").mockReturnValue("kept-id")

    const opened = await agent.apps.open("test-app")

    expect(opened).toEqual({ appId: "test-app", instanceId: "kept-id" })
    expect(agent.apps.getInstance("kept-id")?.status).toBe("pending")
  })
})
