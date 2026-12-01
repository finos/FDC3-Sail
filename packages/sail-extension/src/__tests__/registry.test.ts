import { describe, expect, it } from "vite-plus/test"
import { SailExtensionRegistry } from "../registry"
import type { SailExtensionManifest, SailExtensionStorage } from "../types"

function memoryStorage(): SailExtensionStorage {
  const entries = new Map<string, unknown>()
  return {
    get<T>(key: string) {
      return Promise.resolve((entries.has(key) ? entries.get(key) : null) as T | null)
    },
    set(key, value) {
      entries.set(key, value)
      return Promise.resolve()
    },
    remove(key) {
      entries.delete(key)
      return Promise.resolve()
    },
    onChange() {
      return () => {}
    },
  }
}

function manifest(
  partial: Partial<SailExtensionManifest> & Pick<SailExtensionManifest, "id">,
): SailExtensionManifest {
  return {
    title: partial.title ?? partial.id,
    version: partial.version ?? "1.0.0",
    activation: partial.activation ?? { module: "./activate.js" },
    ...partial,
  }
}

describe("SailExtensionRegistry", () => {
  it("activates extensions in dependency order and exposes exports", async () => {
    const manifests: Record<string, SailExtensionManifest> = {
      "https://x/a.json": manifest({
        id: "a",
        activation: { module: "/a/activate.js" },
        exports: { "cap.a": {} },
      }),
      "https://x/b.json": manifest({
        id: "b",
        activation: { module: "/b/activate.js" },
        extensionDependencies: ["cap.a"],
        exports: { "cap.b": {} },
      }),
    }

    const registry = new SailExtensionRegistry({
      createStorage: () => memoryStorage(),
      fetchJson: url => Promise.resolve(manifests[url]),
      importModule: url => {
        if (url.endsWith("/a/activate.js")) {
          return Promise.resolve({
            activate: () => ({ exports: { "cap.a": { from: "a" } } }),
          })
        }
        if (url.endsWith("/b/activate.js")) {
          return Promise.resolve({
            activate(ctx: { getExport: (id: string) => unknown }) {
              expect(ctx.getExport("cap.a")).toEqual({ from: "a" })
              return { exports: { "cap.b": { from: "b" } } }
            },
            deactivate: () => {},
          })
        }
        return Promise.reject(new Error(`unexpected module ${url}`))
      },
    })

    await registry.load(["https://x/b.json", "https://x/a.json"])
    expect(registry.getExport("cap.a")).toEqual({ from: "a" })
    expect(registry.getExport("cap.b")).toEqual({ from: "b" })
    await registry.disposeAll()
  })

  it("rejects invalid manifests and missing activate exports", async () => {
    const registry = new SailExtensionRegistry({
      createStorage: () => memoryStorage(),
      fetchJson: () => Promise.resolve({ id: "bad" }),
      importModule: () => Promise.resolve({}),
    })
    await expect(registry.load(["https://x/bad.json"])).rejects.toThrow(
      /Invalid sail.extension.json/,
    )
  })

  it("rejects duplicate platform export ids", () => {
    const registry = new SailExtensionRegistry({
      platformExports: { "cap.x": 1 },
      createStorage: () => memoryStorage(),
    })
    expect(() => registry.registerExport("cap.x", 2)).toThrow(/Duplicate capability id/)
  })
})
