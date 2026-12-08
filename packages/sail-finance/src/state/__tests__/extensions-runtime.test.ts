import { beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { pathToFileURL } from "node:url"
import path from "node:path"
import { fileURLToPath } from "node:url"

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

function installLocalStorage(): void {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, String(value))
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
      clear: () => store.clear(),
      key: (index: number) => [...store.keys()][index] ?? null,
      get length() {
        return store.size
      },
    } satisfies Storage,
  })
}

describe("sail-finance extensions-runtime", () => {
  beforeEach(() => {
    installLocalStorage()
    vi.resetModules()
    loadActiveExtensionManifestUrls.mockReset()
    registryLoad.mockReset()
    registryGetExport.mockClear()
    loadActiveExtensionManifestUrls.mockResolvedValue([
      "http://localhost/extensions/demo/sail.extension.json",
    ])
    registryLoad.mockResolvedValue(undefined)
  })

  it("creates platform caps and loads the registry", async () => {
    const runtime = await import("../extensions-runtime")
    const capsA = runtime.getPlatformCaps()
    const capsB = runtime.getPlatformCaps()
    expect(capsA).toBe(capsB)

    const registry = await runtime.loadRegistry()
    expect(registryLoad).toHaveBeenCalledOnce()
    expect(await runtime.loadRegistry()).toBe(registry)
    expect(registryLoad).toHaveBeenCalledOnce()
    expect(runtime.getExtensionExport("cap")).toEqual({ ok: true })
  })

  it("warns when registry.load fails but still returns the registry", async () => {
    registryLoad.mockRejectedValueOnce(new Error("boom"))
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const runtime = await import("../extensions-runtime")
    const registry = await runtime.loadRegistry()
    expect(registry).toBeDefined()
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("Extension load failed"),
      expect.any(Error),
    )
    warn.mockRestore()
  })

  it("loads UI contributions and filters by type", async () => {
    const runtime = await import("../extensions-runtime")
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
    expect(loaded[0]).toMatchObject({ id: "demo-config", type: "sail.ui.config" })
    expect(runtime.getLoadedExtensionUIs("sail.ui.config")).toHaveLength(1)
    expect(runtime.getLoadedExtensionUIs()).toHaveLength(1)
    expect(await runtime.loadExtensionUIs()).toBe(loaded)
  })

  it("warns and continues when a UI manifest fails to load", async () => {
    const runtime = await import("../extensions-runtime")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("network down"))),
    )

    expect(await runtime.loadExtensionUIs()).toEqual([])
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("Failed to load extension UI"),
      expect.any(Error),
    )
    warn.mockRestore()
  })
})
