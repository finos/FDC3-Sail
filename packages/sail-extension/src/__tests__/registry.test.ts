import { describe, expect, it, vi } from "vite-plus/test"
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

    const disposed: string[] = []
    const registry = new SailExtensionRegistry({
      createStorage: () => memoryStorage(),
      fetchJson: url => Promise.resolve(manifests[url]),
      importModule: url => {
        if (url.endsWith("/a/activate.js")) {
          return Promise.resolve({
            activate: (ctx: { subscriptions: { push: (d: { dispose: () => void }) => void } }) => {
              ctx.subscriptions.push({
                dispose: () => {
                  disposed.push("a-sub")
                },
              })
              return { exports: { "cap.a": { from: "a" } } }
            },
            deactivate: () => {
              disposed.push("a-deact")
            },
          })
        }
        if (url.endsWith("/b/activate.js")) {
          return Promise.resolve({
            activate(ctx: { getExport: (id: string) => unknown }) {
              expect(ctx.getExport("cap.a")).toEqual({ from: "a" })
              return { exports: { "cap.b": { from: "b" } } }
            },
            deactivate: () => {
              disposed.push("b-deact")
            },
          })
        }
        return Promise.reject(new Error(`unexpected module ${url}`))
      },
    })

    await registry.load(["https://x/b.json", "https://x/a.json"])
    expect(registry.getExport("cap.a")).toEqual({ from: "a" })
    expect(registry.getExport("cap.b")).toEqual({ from: "b" })
    await registry.disposeAll()
    expect(disposed).toEqual(["b-deact", "a-sub", "a-deact"])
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

  it("rejects missing activate(), undeclared export values, and already-loaded ids", async () => {
    const registry = new SailExtensionRegistry({
      createStorage: () => memoryStorage(),
      fetchJson: () =>
        Promise.resolve(
          manifest({
            id: "a",
            activation: { module: "/a/activate.js" },
            exports: { "cap.a": {} },
          }),
        ),
      importModule: () => Promise.resolve({}),
    })
    await expect(registry.load(["https://x/a.json"])).rejects.toThrow(/does not export activate/)

    const registry2 = new SailExtensionRegistry({
      createStorage: () => memoryStorage(),
      fetchJson: () =>
        Promise.resolve(
          manifest({
            id: "a",
            activation: { module: "/a/activate.js" },
            exports: { "cap.a": {} },
          }),
        ),
      importModule: () =>
        Promise.resolve({
          activate: () => ({ exports: {} }),
        }),
    })
    await expect(registry2.load(["https://x/a.json"])).rejects.toThrow(
      /declared export cap\.a but activate\(\) did not provide it/,
    )

    const registry3 = new SailExtensionRegistry({
      createStorage: () => memoryStorage(),
      fetchJson: () =>
        Promise.resolve(
          manifest({
            id: "a",
            activation: { module: "/a/activate.js" },
          }),
        ),
      importModule: () =>
        Promise.resolve({
          activate: () => ({}),
        }),
    })
    await registry3.load(["https://x/a.json"])
    await expect(registry3.load(["https://x/a.json"])).rejects.toThrow(/already loaded/)
  })

  it("rejects missing dependencies, cycles, and duplicate capability providers", async () => {
    const missingDep = new SailExtensionRegistry({
      createStorage: () => memoryStorage(),
      fetchJson: () =>
        Promise.resolve(
          manifest({
            id: "a",
            extensionDependencies: ["cap.missing"],
            activation: { module: "/a/activate.js" },
          }),
        ),
      importModule: () =>
        Promise.resolve({
          activate: () => ({}),
        }),
    })
    await expect(missingDep.load(["https://x/a.json"])).rejects.toThrow(/cycle or missing provider/)

    const cycle = new SailExtensionRegistry({
      createStorage: () => memoryStorage(),
      fetchJson: url =>
        Promise.resolve(
          url.includes("a.json")
            ? manifest({
                id: "a",
                extensionDependencies: ["cap.b"],
                exports: { "cap.a": {} },
                activation: { module: "/a/activate.js" },
              })
            : manifest({
                id: "b",
                extensionDependencies: ["cap.a"],
                exports: { "cap.b": {} },
                activation: { module: "/b/activate.js" },
              }),
        ),
      importModule: () =>
        Promise.resolve({
          activate: () => ({ exports: { "cap.a": 1, "cap.b": 1 } }),
        }),
    })
    await expect(cycle.load(["https://x/a.json", "https://x/b.json"])).rejects.toThrow(
      /cycle or missing provider/,
    )

    const dup = new SailExtensionRegistry({
      createStorage: () => memoryStorage(),
      fetchJson: url =>
        Promise.resolve(
          url.includes("a.json")
            ? manifest({
                id: "a",
                exports: { "cap.shared": {} },
                activation: { module: "/a/activate.js" },
              })
            : manifest({
                id: "b",
                exports: { "cap.shared": {} },
                activation: { module: "/b/activate.js" },
              }),
        ),
      importModule: () => Promise.resolve({ activate: () => ({ exports: { "cap.shared": 1 } }) }),
    })
    await expect(dup.load(["https://x/a.json", "https://x/b.json"])).rejects.toThrow(
      /Duplicate capability id/,
    )
  })

  it("uses default fetchJson and surfaces non-OK responses", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) }),
    )
    vi.stubGlobal("fetch", fetchMock)
    const registry = new SailExtensionRegistry({
      createStorage: () => memoryStorage(),
      importModule: () => Promise.resolve({ activate: () => ({}) }),
    })
    await expect(registry.load(["https://x/missing.json"])).rejects.toThrow(/Failed to fetch/)
    vi.unstubAllGlobals()
  })
})
