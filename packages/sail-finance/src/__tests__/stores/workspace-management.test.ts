import { beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { createWorkspaceStore, remapDockviewLayoutPanelIds } from "../../stores/workspace-store"

function installMemoryLocalStorage() {
  const store = new Map<string, string>()
  vi.spyOn(window.localStorage, "getItem").mockImplementation(key => store.get(key) ?? null)
  vi.spyOn(window.localStorage, "setItem").mockImplementation((key, value) => {
    store.set(key, value)
  })
  vi.spyOn(window.localStorage, "removeItem").mockImplementation(key => {
    store.delete(key)
  })
  vi.spyOn(window.localStorage, "clear").mockImplementation(() => {
    store.clear()
  })
  return store
}

describe("workspace-store management actions", () => {
  beforeEach(() => {
    installMemoryLocalStorage()
  })

  it("createWorkspace initializes a Main tab and sets activeTabId", () => {
    const store = createWorkspaceStore()
    const created = store.getState().createWorkspace("Desk A", "Equities desk")

    expect(created.name).toBe("Desk A")
    expect(created.description).toBe("Equities desk")
    expect(created.layout.tabs.size).toBe(1)
    expect(created.layout.activeTabId).toBeTruthy()
    const activeTab = created.layout.tabs.get(created.layout.activeTabId)
    expect(activeTab?.name).toBe("Main")
    expect(activeTab?.panels.size).toBe(0)
  })

  it("duplicateWorkspace clones tabs, mints fresh ids, and remaps dockviewLayout without prefix corruption", () => {
    const store = createWorkspaceStore()
    const sourceId = store.getState().activeWorkspaceId
    const source = store.getState().getWorkspace(sourceId)!
    const sourceTabId = source.layout.activeTabId

    store.getState().addPanel(sourceId, sourceTabId, {
      panelId: "app-1",
      appId: "app",
      title: "App 1",
      url: "https://example.com/1",
      icon: null,
    })
    store.getState().addPanel(sourceId, sourceTabId, {
      panelId: "app-10",
      appId: "app",
      title: "App 10",
      url: "https://example.com/10",
      icon: null,
    })

    store.getState().setDockviewLayout(sourceId, {
      panels: {
        "app-1": { id: "app-1", title: "App 1" },
        "app-10": { id: "app-10", title: "App 10" },
      },
      grid: {
        root: {
          type: "branch",
          data: [
            { type: "leaf", data: { views: ["app-1", "app-10"] } },
            { type: "leaf", data: { views: ["app-1-unrelated"] } },
          ],
        },
      },
    })

    const copy = store.getState().duplicateWorkspace(sourceId, "Desk Copy", "Copied layout")
    expect(copy).toBeDefined()
    expect(copy!.uuid).not.toBe(sourceId)
    expect(copy!.name).toBe("Desk Copy")
    expect(copy!.description).toBe("Copied layout")

    const copyTabIds = Array.from(copy!.layout.tabs.keys())
    expect(copyTabIds).toHaveLength(1)
    expect(copyTabIds[0]).not.toBe(sourceTabId)
    expect(copy!.layout.activeTabId).toBe(copyTabIds[0])

    const copyPanels = store.getState().getAllPanelsForWorkspace(copy!.uuid)
    const sourcePanels = store.getState().getAllPanelsForWorkspace(sourceId)
    expect(copyPanels).toHaveLength(2)

    const copyPanel1 = copyPanels.find(p => p.title === "App 1")!
    const copyPanel10 = copyPanels.find(p => p.title === "App 10")!
    expect(copyPanel1.panelId).not.toBe("app-1")
    expect(copyPanel10.panelId).not.toBe("app-10")
    expect(copyPanel10.panelId).not.toContain(copyPanel1.panelId)

    const copyLayout = copy!.layout.dockviewLayout as {
      panels: Record<string, { id: string; title: string }>
      grid: { root: { data: { data: { views: string[] } }[] } }
    }
    expect(copyLayout.panels["app-1"]).toBeUndefined()
    expect(copyLayout.panels["app-10"]).toBeUndefined()
    expect(copyLayout.panels[copyPanel1.panelId]?.id).toBe(copyPanel1.panelId)
    expect(copyLayout.panels[copyPanel10.panelId]?.id).toBe(copyPanel10.panelId)
    expect(copyLayout.grid.root.data[0]?.data.views).toEqual([
      copyPanel1.panelId,
      copyPanel10.panelId,
    ])
    // Exact match only: an id sharing a prefix with app-1 is left untouched
    expect(copyLayout.grid.root.data[1]?.data.views).toEqual(["app-1-unrelated"])

    // Source workspace remains untouched
    expect(sourcePanels.map(p => p.panelId)).toEqual(["app-1", "app-10"])
  })

  it("duplicateWorkspace returns undefined when source workspace does not exist", () => {
    const store = createWorkspaceStore()
    expect(store.getState().duplicateWorkspace("missing", "Copy")).toBeUndefined()
  })

  it("deleteWorkspace removes non-active workspace and falls back when deleting active", () => {
    const store = createWorkspaceStore()
    const firstId = store.getState().activeWorkspaceId
    const second = store.getState().createWorkspace("Second")

    store.getState().setActiveWorkspace(second.uuid)
    expect(store.getState().activeWorkspaceId).toBe(second.uuid)

    store.getState().deleteWorkspace(second.uuid)
    expect(store.getState().getWorkspace(second.uuid)).toBeUndefined()
    expect(store.getState().activeWorkspaceId).toBe(firstId)
  })
})

describe("remapDockviewLayoutPanelIds", () => {
  it("handles null, primitives, arrays, and nested objects safely", () => {
    const map = new Map([["old", "new"]])
    expect(remapDockviewLayoutPanelIds(null, map)).toBeNull()
    expect(remapDockviewLayoutPanelIds(42, map)).toBe(42)
    expect(remapDockviewLayoutPanelIds("old", map)).toBe("new")
    expect(remapDockviewLayoutPanelIds("old-2", map)).toBe("old-2")
    expect(remapDockviewLayoutPanelIds({ old: ["old", "old-2"] }, map)).toEqual({
      new: ["new", "old-2"],
    })
  })
})
