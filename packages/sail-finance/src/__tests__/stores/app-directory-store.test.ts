import { describe, it, expect, vi } from "vite-plus/test"
import type { SailDesktopAgent } from "@finos/sail-browser-agent"
import type { DirectoryApp } from "../../types/common"
import { createAppDirectoryStore } from "../../stores/app-directory-store"

const SAMPLE_APPS: DirectoryApp[] = [
  {
    appId: "app-one",
    name: "App One",
    title: "App One",
    type: "web",
    details: { url: "https://example.com/1" },
  },
]

describe("createAppDirectoryStore", () => {
  it("loads, adds, updates, removes, and clears apps", async () => {
    const agent = {
      apps: {
        getAll: vi.fn(() => SAMPLE_APPS),
        addDirectory: vi.fn(() => Promise.resolve()),
      },
    } as unknown as SailDesktopAgent

    const store = createAppDirectoryStore(agent)
    await store.getState().refreshApps()
    expect(store.getState().apps).toHaveLength(1)

    store.getState().addApp({
      appId: "app-two",
      name: "App Two",
      title: "App Two",
      type: "web",
      details: { url: "https://example.com/2" },
    })
    expect(store.getState().apps).toHaveLength(2)

    store.getState().updateApp("app-two", { title: "Updated Two" })
    expect(store.getState().apps.find(a => a.appId === "app-two")?.title).toBe("Updated Two")

    store.getState().removeApp("app-one")
    expect(store.getState().apps.map(a => a.appId)).toEqual(["app-two"])

    store.getState().clearApps()
    expect(store.getState().apps).toEqual([])
  })

  it("loads directories from URLs and records error when directory load fails", async () => {
    const addDirectory = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Network failure"))

    const agent = {
      apps: {
        getAll: vi.fn(() => SAMPLE_APPS),
        addDirectory,
      },
    } as unknown as SailDesktopAgent

    const store = createAppDirectoryStore(agent)
    await store.getState().loadDirectoriesFromUrls(["https://dir.example/1.json"])
    expect(store.getState().directoryUrls).toEqual(["https://dir.example/1.json"])
    expect(store.getState().apps).toHaveLength(1)
    expect(store.getState().error).toBeNull()

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    await store.getState().loadDirectoriesFromUrls(["https://dir.example/bad.json"])
    expect(store.getState().error).toBe("Network failure")
    expect(store.getState().isLoading).toBe(false)
    errSpy.mockRestore()
  })
})
