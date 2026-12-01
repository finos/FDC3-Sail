import { beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { pathToFileURL } from "node:url"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { installLocalStorage } from "./local-storage-mock"

const fixtureUiUrl = pathToFileURL(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures/demo-ui.ts"),
).href

const loadActiveExtensionManifestUrls = vi.fn()
const registryLoad = vi.fn(() => Promise.resolve())
const registryGetExport = vi.fn(() => ({ ok: true }))

vi.mock("@finos/sail-extension", async importOriginal => {
  const actual = await importOriginal<typeof import("@finos/sail-extension")>()
  class FakeRegistry {
    load = registryLoad
    getExport = registryGetExport
  }
  return {
    ...actual,
    SailExtensionRegistry: FakeRegistry,
    loadActiveExtensionManifestUrls,
    resolveExtensionModuleUrl: () => fixtureUiUrl,
  }
})

describe("sail-one extensions-runtime", () => {
  beforeEach(() => {
    installLocalStorage()
    vi.resetModules()
    loadActiveExtensionManifestUrls.mockReset()
    registryLoad.mockClear()
    registryGetExport.mockClear()
    loadActiveExtensionManifestUrls.mockResolvedValue([
      "http://localhost/extensions/demo/sail.extension.json",
    ])
  })

  it("creates platform caps once and loads the extension registry", async () => {
    const runtime = await import("../extensions-runtime")
    const capsA = runtime.getPlatformCaps()
    const capsB = runtime.getPlatformCaps()
    expect(capsA).toBe(capsB)
    expect(capsA.sessions).toBeDefined()
    expect(capsA.bus).toBeDefined()
    expect(capsA.catalog).toBeDefined()
    expect(capsA.storage).toBeDefined()

    expect(runtime.getExtensionRegistry()).toBeNull()
    const registry = await runtime.loadExtensionCores()
    expect(registryLoad).toHaveBeenCalledOnce()
    expect(runtime.getExtensionRegistry()).toBe(registry)
    expect(await runtime.loadExtensionCores()).toBe(registry)
    expect(registryLoad).toHaveBeenCalledOnce()
    expect(runtime.getExtensionExport("anything")).toEqual({ ok: true })
  })

  it("loads UI contributions, notifies subscribers, and filters by type", async () => {
    const runtime = await import("../extensions-runtime")
    const listener = vi.fn()
    const unsubscribe = runtime.subscribeExtensionUIs(listener)

    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve({
          json: () =>
            Promise.resolve({
              id: "sail.demo",
              title: "Demo",
              version: "1.0.0",
              activation: { module: "./activate.ts" },
              contributes: {
                "sail.ui.config": [{ module: "./ui.tsx" }],
              },
            }),
        }),
      ),
    )

    const loaded = await runtime.loadExtensionUIs()
    expect(loaded).toHaveLength(1)
    expect(loaded[0]).toMatchObject({
      id: "demo-config",
      type: "sail.ui.config",
      coreId: "sail.demo",
    })
    expect(listener).toHaveBeenCalled()
    expect(runtime.getLoadedExtensionUIs("sail.ui.config")).toHaveLength(1)
    expect(runtime.getLoadedExtensionUIs("missing")).toHaveLength(0)
    expect(await runtime.loadExtensionUIs()).toBe(loaded)

    unsubscribe()
  })

  it("warns and continues when a UI manifest fails to load", async () => {
    const runtime = await import("../extensions-runtime")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("network down"))),
    )

    const loaded = await runtime.loadExtensionUIs()
    expect(loaded).toEqual([])
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("Failed to load extension UI"),
      expect.any(Error),
    )
    warn.mockRestore()
  })
})
