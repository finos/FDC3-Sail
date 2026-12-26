import { beforeEach, describe, expect, it, vi } from "vite-plus/test"
import type {
  AppChannelChangeEvent,
  AppConnectionMetadata,
  SailDesktopAgent,
} from "@finos/sail-browser-agent"
import type { BrowserTypes } from "@finos/fdc3"

import { persistPanelChannels } from "../../stores/panel-channel-persistence"
import { createWorkspaceStore } from "../../stores/workspace-store"

function createFakeAgent() {
  const connectListeners = new Set<(metadata: AppConnectionMetadata) => void>()
  const disconnectListeners = new Set<(instanceId: string) => void>()
  const channelChangeListeners = new Set<(event: AppChannelChangeEvent) => void>()

  const getAppChannel = vi.fn<(instanceId: string) => BrowserTypes.Channel | null>(() => null)
  const changeAppChannel = vi.fn<(instanceId: string, channelId: string | null) => Promise<void>>(
    () => Promise.resolve(),
  )

  const agent = {
    apps: {
      onConnect: vi.fn((listener: (metadata: AppConnectionMetadata) => void) => {
        connectListeners.add(listener)
        return () => {
          connectListeners.delete(listener)
        }
      }),
      onDisconnect: vi.fn((listener: (instanceId: string) => void) => {
        disconnectListeners.add(listener)
        return () => {
          disconnectListeners.delete(listener)
        }
      }),
    },
    channels: {
      getAppChannel,
      changeAppChannel,
      onAppChannelChange: vi.fn((listener: (event: AppChannelChangeEvent) => void) => {
        channelChangeListeners.add(listener)
        return () => {
          channelChangeListeners.delete(listener)
        }
      }),
    },
  } as unknown as Pick<SailDesktopAgent, "apps" | "channels">

  return {
    agent,
    getAppChannel,
    changeAppChannel,
    emitConnect: (overrides: Partial<AppConnectionMetadata> = {}) => {
      const metadata: AppConnectionMetadata = {
        instanceId: "inst-1",
        appId: "test-app",
        connectionAttemptUuid: "attempt-1",
        messageOrigin: "https://example.com",
        source: window,
        port: {} as MessagePort,
        connectedAt: new Date(),
        ...overrides,
      }
      connectListeners.forEach(fn => fn(metadata))
    },
    emitDisconnect: (instanceId: string) => {
      disconnectListeners.forEach(fn => fn(instanceId))
    },
    emitChannelChange: (instanceId: string, channelId: string | null) => {
      channelChangeListeners.forEach(fn => fn({ instanceId, channelId, channel: null }))
    },
  }
}

const flushMicrotasks = () => new Promise<void>(resolve => queueMicrotask(resolve))

describe("workspace-store panel channels", () => {
  let backing: Map<string, string>

  beforeEach(() => {
    backing = new Map()
    vi.spyOn(localStorage, "getItem").mockImplementation((key: string) => backing.get(key) ?? null)
    vi.spyOn(localStorage, "setItem").mockImplementation((key: string, value: string) => {
      backing.set(key, value)
    })
    vi.spyOn(localStorage, "removeItem").mockImplementation((key: string) => {
      backing.delete(key)
    })
    vi.spyOn(localStorage, "clear").mockImplementation(() => {
      backing.clear()
    })
  })

  it("saves, updates, and clears a panel channel, and skips redundant writes", () => {
    const store = createWorkspaceStore()
    const { activeWorkspaceId } = store.getState()
    const tabId = store.getState().getWorkspace(activeWorkspaceId)!.layout.activeTabId

    store.getState().addPanel(activeWorkspaceId, tabId, {
      panelId: "panel-1",
      appId: "app-1",
      title: "App 1",
      url: "https://example.com",
      icon: null,
    })

    expect(store.getState().getPanelChannel("panel-1")).toBeNull()

    const setItemSpy = vi.spyOn(localStorage, "setItem")
    setItemSpy.mockClear()

    // Setting null when already unset is a no-op
    store.getState().setPanelChannel("panel-1", null)
    expect(setItemSpy).not.toHaveBeenCalled()

    store.getState().setPanelChannel("panel-1", "fdc3.channel.1")
    expect(store.getState().getPanelChannel("panel-1")).toBe("fdc3.channel.1")
    expect(store.getState().getPanel(activeWorkspaceId, tabId, "panel-1")?.channelId).toBe(
      "fdc3.channel.1",
    )
    expect(setItemSpy).toHaveBeenCalledTimes(1)

    // Setting the same channel again does not trigger a persist write
    store.getState().setPanelChannel("panel-1", "fdc3.channel.1")
    expect(setItemSpy).toHaveBeenCalledTimes(1)

    // Updating to a new channel persists
    store.getState().setPanelChannel("panel-1", "fdc3.channel.2")
    expect(store.getState().getPanelChannel("panel-1")).toBe("fdc3.channel.2")
    expect(setItemSpy).toHaveBeenCalledTimes(2)

    // Clearing removes channelId from the panel
    store.getState().setPanelChannel("panel-1", null)
    expect(store.getState().getPanelChannel("panel-1")).toBeNull()
    expect(
      store.getState().getPanel(activeWorkspaceId, tabId, "panel-1")?.channelId,
    ).toBeUndefined()
  })

  it("ignores unknown panel ids", () => {
    const store = createWorkspaceStore()
    const setItemSpy = vi.spyOn(localStorage, "setItem")
    setItemSpy.mockClear()

    expect(store.getState().getPanelChannel("does-not-exist")).toBeNull()
    store.getState().setPanelChannel("does-not-exist", "fdc3.channel.1")
    expect(setItemSpy).not.toHaveBeenCalled()
  })

  it("persists and rehydrates panel channelId across store reloads", () => {
    const store = createWorkspaceStore()
    const { activeWorkspaceId } = store.getState()
    const tabId = store.getState().getWorkspace(activeWorkspaceId)!.layout.activeTabId

    store.getState().addPanel(activeWorkspaceId, tabId, {
      panelId: "panel-1",
      appId: "app-1",
      title: "App 1",
      url: "https://example.com",
      icon: null,
    })
    store.getState().setPanelChannel("panel-1", "fdc3.channel.1")

    const reloaded = createWorkspaceStore()
    expect(reloaded.getState().getPanelChannel("panel-1")).toBe("fdc3.channel.1")
  })
})

describe("persistPanelChannels", () => {
  let backing: Map<string, string>

  beforeEach(() => {
    backing = new Map()
    vi.spyOn(localStorage, "getItem").mockImplementation((key: string) => backing.get(key) ?? null)
    vi.spyOn(localStorage, "setItem").mockImplementation((key: string, value: string) => {
      backing.set(key, value)
    })
    vi.spyOn(localStorage, "removeItem").mockImplementation((key: string) => {
      backing.delete(key)
    })
    vi.spyOn(localStorage, "clear").mockImplementation(() => {
      backing.clear()
    })
  })

  function setupStoreWithPanel(panelId = "panel-1") {
    const store = createWorkspaceStore()
    const { activeWorkspaceId } = store.getState()
    const tabId = store.getState().getWorkspace(activeWorkspaceId)!.layout.activeTabId
    store.getState().addPanel(activeWorkspaceId, tabId, {
      panelId,
      appId: "test-app",
      title: "Test App",
      url: "https://example.com",
      icon: null,
    })
    return store
  }

  it("saves channel changes against the panel id", () => {
    const store = setupStoreWithPanel("panel-1")
    const fake = createFakeAgent()
    const dispose = persistPanelChannels(fake.agent, store.getState)

    fake.emitConnect({ instanceId: "panel-1", hostIdentifier: "panel-1" })
    fake.emitChannelChange("panel-1", "fdc3.channel.1")
    expect(store.getState().getPanelChannel("panel-1")).toBe("fdc3.channel.1")

    fake.emitChannelChange("panel-1", null)
    expect(store.getState().getPanelChannel("panel-1")).toBeNull()

    dispose()
  })

  it("saves channel changes against hostIdentifier when it differs from instanceId", () => {
    const store = setupStoreWithPanel("host-panel-1")
    const fake = createFakeAgent()
    const dispose = persistPanelChannels(fake.agent, store.getState)

    fake.emitConnect({ instanceId: "validated-inst-42", hostIdentifier: "host-panel-1" })
    fake.emitChannelChange("validated-inst-42", "fdc3.channel.3")

    expect(store.getState().getPanelChannel("host-panel-1")).toBe("fdc3.channel.3")
    dispose()
  })

  it("restores a saved channel on connect in a microtask", async () => {
    const store = setupStoreWithPanel("host-panel-1")
    store.getState().setPanelChannel("host-panel-1", "fdc3.channel.2")

    const fake = createFakeAgent()
    const dispose = persistPanelChannels(fake.agent, store.getState)

    fake.emitConnect({ instanceId: "validated-inst-99", hostIdentifier: "host-panel-1" })

    // Not called synchronously during onConnect
    expect(fake.changeAppChannel).not.toHaveBeenCalled()

    await flushMicrotasks()
    expect(fake.changeAppChannel).toHaveBeenCalledWith("validated-inst-99", "fdc3.channel.2")

    dispose()
  })

  it("does not call changeAppChannel when no channel is saved or app is already on it", async () => {
    const store = setupStoreWithPanel("panel-1")
    const fake = createFakeAgent()
    const dispose = persistPanelChannels(fake.agent, store.getState)

    // No saved channel
    fake.emitConnect({ instanceId: "inst-1", hostIdentifier: "panel-1" })
    await flushMicrotasks()
    expect(fake.changeAppChannel).not.toHaveBeenCalled()

    // Already on the saved channel
    store.getState().setPanelChannel("panel-1", "fdc3.channel.1")
    fake.getAppChannel.mockReturnValue({
      id: "fdc3.channel.1",
      type: "user",
    })
    fake.emitConnect({ instanceId: "inst-2", hostIdentifier: "panel-1" })
    await flushMicrotasks()
    expect(fake.changeAppChannel).not.toHaveBeenCalled()

    dispose()
  })

  it("logs and swallows errors when changeAppChannel rejects", async () => {
    const store = setupStoreWithPanel("panel-1")
    store.getState().setPanelChannel("panel-1", "fdc3.channel.missing")

    const fake = createFakeAgent()
    fake.changeAppChannel.mockRejectedValueOnce(new Error("Channel does not exist"))
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const dispose = persistPanelChannels(fake.agent, store.getState)
    fake.emitConnect({ instanceId: "inst-1", hostIdentifier: "panel-1" })

    await flushMicrotasks()
    await flushMicrotasks()
    expect(warnSpy).toHaveBeenCalled()

    dispose()
  })

  it("ignores events after dispose and skips restore if disconnected before microtask", async () => {
    const store = setupStoreWithPanel("panel-1")
    store.getState().setPanelChannel("panel-1", "fdc3.channel.1")

    const fake = createFakeAgent()
    const dispose = persistPanelChannels(fake.agent, store.getState)

    // Disconnect before microtask fires
    fake.emitConnect({ instanceId: "inst-1", hostIdentifier: "panel-1" })
    fake.emitDisconnect("inst-1")
    await flushMicrotasks()
    expect(fake.changeAppChannel).not.toHaveBeenCalled()

    // Dispose unsubscribes all listeners
    dispose()
    fake.emitConnect({ instanceId: "inst-2", hostIdentifier: "panel-1" })
    fake.emitChannelChange("inst-2", "fdc3.channel.2")
    await flushMicrotasks()

    expect(fake.changeAppChannel).not.toHaveBeenCalled()
    expect(store.getState().getPanelChannel("panel-1")).toBe("fdc3.channel.1")
  })
})
