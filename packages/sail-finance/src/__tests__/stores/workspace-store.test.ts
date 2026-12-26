import { beforeEach, describe, expect, it, vi } from "vite-plus/test"

import {
  exportWorkspaceProfile,
  fetchWorkspaceProfile,
  parseWorkspaceProfile,
  seedDefaultWorkspaceProfile,
  workspaceProfileToState,
  type WorkspaceProfile,
} from "../../stores/workspace-profile"
import {
  WORKSPACE_STORE_STORAGE_KEY,
  createWorkspaceStore,
  hasPersistedWorkspaceStore,
} from "../../stores/workspace-store"

const DEMO_LAYOUT = {
  grid: {
    root: {
      type: "branch",
      data: [{ type: "leaf", data: { id: "g1", views: ["p1"] }, size: 600 }],
    },
    width: 1200,
    height: 800,
    orientation: "HORIZONTAL",
  },
  panels: {
    p1: { id: "p1", contentComponent: "fdc3", title: "TraderX" },
  },
  activeGroup: "g1",
}

const DEMO_PROFILE: WorkspaceProfile = {
  activeWorkspaceId: "traderx-demo",
  workspaces: [
    {
      uuid: "traderx-demo",
      name: "TraderX Demo",
      timeLastSaved: 1700000000000,
      activeTabId: "tab-main",
      dockviewLayout: DEMO_LAYOUT,
      tabs: [
        {
          tabId: "tab-main",
          name: "Main",
          panels: [
            {
              panelId: "p1",
              appId: "traderx",
              title: "TraderX",
              url: "http://localhost:3005",
              icon: "http://localhost:3005/icon.png",
            },
            {
              panelId: "p2",
              appId: "pricer",
              title: "Pricer",
              url: "http://localhost:3006",
              icon: null,
            },
          ],
        },
      ],
    },
  ],
}

describe("workspace-store persistence", () => {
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

  it("serializes workspaces, tabs, panels, and dockviewLayout to localStorage and rehydrates them", () => {
    const store = createWorkspaceStore()
    const { activeWorkspaceId } = store.getState()
    const workspace = store.getState().getWorkspace(activeWorkspaceId)
    expect(workspace).toBeDefined()
    const tabId = workspace!.layout.activeTabId

    store.getState().addPanel(activeWorkspaceId, tabId, {
      panelId: "panel-1",
      appId: "traderx",
      title: "TraderX",
      url: "http://localhost:3005",
      icon: "http://localhost:3005/icon.png",
    })
    store.getState().setDockviewLayout(activeWorkspaceId, DEMO_LAYOUT)

    const raw = localStorage.getItem(WORKSPACE_STORE_STORAGE_KEY)
    expect(raw).not.toBeNull()

    const parsed = JSON.parse(raw!) as {
      state: { workspaces: unknown; activeWorkspaceId: string }
    }
    expect(Array.isArray(parsed.state.workspaces)).toBe(true)
    expect(parsed.state.activeWorkspaceId).toBe(activeWorkspaceId)

    // Rehydrate into a brand-new store instance (simulating page reload)
    const reloaded = createWorkspaceStore()
    const restoredWorkspace = reloaded.getState().getWorkspace(activeWorkspaceId)

    expect(reloaded.getState().activeWorkspaceId).toBe(activeWorkspaceId)
    expect(reloaded.getState().workspaces).toBeInstanceOf(Map)
    expect(restoredWorkspace).toBeDefined()
    expect(restoredWorkspace!.layout.tabs).toBeInstanceOf(Map)
    expect(restoredWorkspace!.layout.dockviewLayout).toEqual(DEMO_LAYOUT)

    const restoredPanels = reloaded.getState().getPanelsForTab(activeWorkspaceId, tabId)
    expect(restoredPanels).toHaveLength(1)
    expect(restoredPanels[0]).toEqual({
      panelId: "panel-1",
      appId: "traderx",
      title: "TraderX",
      url: "http://localhost:3005",
      icon: "http://localhost:3005/icon.png",
    })
  })

  it("falls back to a fresh default workspace when localStorage has legacy empty-object Maps or invalid JSON", () => {
    backing.set(
      WORKSPACE_STORE_STORAGE_KEY,
      JSON.stringify({
        state: { workspaces: {}, activeWorkspaceId: "broken-id" },
        version: 0,
      }),
    )

    expect(hasPersistedWorkspaceStore()).toBe(false)

    const fromLegacy = createWorkspaceStore()
    expect(fromLegacy.getState().workspaces).toBeInstanceOf(Map)
    expect(fromLegacy.getState().workspaces.size).toBe(1)
    expect(fromLegacy.getState().activeWorkspaceId).not.toBe("broken-id")

    backing.set(WORKSPACE_STORE_STORAGE_KEY, "{not valid json")
    expect(hasPersistedWorkspaceStore()).toBe(false)

    const fromCorrupt = createWorkspaceStore()
    expect(fromCorrupt.getState().workspaces.size).toBe(1)
  })

  it("seeds initial state from a profile, persists it, and round-trips exportProfile/importProfile", () => {
    const store = createWorkspaceStore()
    store.getState().importProfile(DEMO_PROFILE)

    expect(store.getState().activeWorkspaceId).toBe("traderx-demo")
    expect(store.getState().getPanelsForTab("traderx-demo", "tab-main")).toHaveLength(2)
    expect(store.getState().getDockviewLayout("traderx-demo")).toEqual(DEMO_LAYOUT)

    const exported = store.getState().exportProfile()
    expect(exported).toEqual(DEMO_PROFILE)

    const targetStore = createWorkspaceStore()
    targetStore.getState().importProfile(exported)

    expect(hasPersistedWorkspaceStore()).toBe(true)
    expect(targetStore.getState().activeWorkspaceId).toBe("traderx-demo")
    expect(targetStore.getState().getDockviewLayout("traderx-demo")).toEqual(DEMO_LAYOUT)
    expect(targetStore.getState().getPanelsForTab("traderx-demo", "tab-main")).toHaveLength(2)
  })
})

describe("workspace-profile parsing and fetching", () => {
  it("fills defaults for omitted IDs, active selections, icon, and dockviewLayout", () => {
    let seq = 0
    const profile = parseWorkspaceProfile({
      workspaces: [
        {
          name: "Minimal",
          tabs: [
            {
              name: "Primary",
              panels: [{ appId: "app-a", title: "App A", url: "https://example.com/a" }],
            },
          ],
        },
      ],
    })

    const state = workspaceProfileToState(profile, {
      createId: () => `id-${++seq}`,
      now: () => 12345,
    })

    expect(state.activeWorkspaceId).toBe("id-1")
    const ws = state.workspaces.get("id-1")
    expect(ws).toBeDefined()
    expect(ws!.timeLastSaved).toBe(12345)
    expect(ws!.layout.activeTabId).toBe("id-2")
    expect(ws!.layout.dockviewLayout).toBeNull()
    expect(ws!.layout.tabs.get("id-2")?.panels.get("id-3")).toEqual({
      panelId: "id-3",
      appId: "app-a",
      title: "App A",
      url: "https://example.com/a",
      icon: null,
    })

    const reExported = exportWorkspaceProfile(state)
    expect(reExported.activeWorkspaceId).toBe("id-1")
    expect(reExported.workspaces[0]?.tabs[0]?.panels[0]?.icon).toBeNull()
  })

  it("rejects malformed profiles with descriptive errors", () => {
    expect(() => parseWorkspaceProfile(null)).toThrow(/root value must be an object/)
    expect(() => parseWorkspaceProfile({ workspaces: [] })).toThrow(/non-empty array/)
    expect(() => parseWorkspaceProfile({ workspaces: [{ name: "", tabs: [] }] })).toThrow(
      /must be a non-empty string/,
    )
    expect(() =>
      parseWorkspaceProfile({
        workspaces: [
          {
            name: "Bad Panel",
            tabs: [
              { name: "Main", panels: [{ appId: "a", title: "A", url: "https://x", icon: 42 }] },
            ],
          },
        ],
      }),
    ).toThrow(/icon/)
    expect(() =>
      parseWorkspaceProfile({
        workspaces: [
          {
            name: "Unsafe URL",
            tabs: [
              { name: "Main", panels: [{ appId: "a", title: "A", url: "javascript:alert(1)" }] },
            ],
          },
        ],
      }),
    ).toThrow(/http:, https:, or a relative URL/)
  })

  it("fetches and parses a remote workspace profile, and throws on HTTP error or unsafe URL", async () => {
    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      json: () => Promise.resolve(DEMO_PROFILE),
    }) as unknown as typeof fetch

    const loaded = await fetchWorkspaceProfile("/profiles/demo.json", okFetch)
    expect(loaded).toEqual(DEMO_PROFILE)

    const errFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: "Not Found",
    }) as unknown as typeof fetch

    await expect(fetchWorkspaceProfile("/missing.json", errFetch)).rejects.toThrow(/404 Not Found/)
    await expect(fetchWorkspaceProfile("javascript:alert(1)", okFetch)).rejects.toThrow(
      /http:, https:, or a relative URL/,
    )
  })

  it("seeds default profile only when unpersisted and tolerates fetch failures", async () => {
    const importProfile = vi.fn()
    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      json: () => Promise.resolve(DEMO_PROFILE),
    }) as unknown as typeof fetch

    expect(
      await seedDefaultWorkspaceProfile({
        url: "/profiles/demo.json",
        hasPersisted: () => true,
        importProfile,
        fetcher: okFetch,
      }),
    ).toBe(false)
    expect(okFetch).not.toHaveBeenCalled()

    expect(
      await seedDefaultWorkspaceProfile({
        url: "/profiles/demo.json",
        hasPersisted: () => false,
        importProfile,
        fetcher: okFetch,
      }),
    ).toBe(true)
    expect(importProfile).toHaveBeenCalledWith(DEMO_PROFILE)

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const failFetch = vi
      .fn()
      .mockRejectedValue(new Error("network down")) as unknown as typeof fetch
    expect(
      await seedDefaultWorkspaceProfile({
        url: "/profiles/demo.json",
        hasPersisted: () => false,
        importProfile,
        fetcher: failFetch,
      }),
    ).toBe(false)
    expect(warnSpy).toHaveBeenCalled()
  })
})
