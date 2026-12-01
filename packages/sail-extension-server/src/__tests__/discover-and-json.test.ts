import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vite-plus/test"

import { defaultStoredExtensions, discoverExtensions } from "../discover"
import {
  ensureExtensionsJson,
  extensionsJsonPath,
  loadActiveExtensionManifestUrlsFromDisk,
  readExtensionsJson,
  writeExtensionsJson,
} from "../extensions-json"
import {
  collectModuleEntries,
  createExtensionsJsonVitePlugin,
  rewriteManifestForDist,
  rewriteModuleExt,
} from "../vite-plugin"
import { asHookFn } from "./plugin-test-utils"

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function writeExtension(
  extensionsDir: string,
  dirName: string,
  options?: { withUi?: boolean; invalid?: boolean },
): string {
  const root = path.join(extensionsDir, dirName)
  fs.mkdirSync(root, { recursive: true })
  fs.writeFileSync(path.join(root, "activate.ts"), "export function activate() { return {} }\n")
  if (options?.withUi) {
    fs.writeFileSync(
      path.join(root, "ui.tsx"),
      "export default { id: 'ui', title: 'UI', type: 'sail.ui.config', mount() { return () => {} } }\n",
    )
  }
  const manifest = options?.invalid
    ? { id: "bad" }
    : {
        id: `sail.${dirName}`,
        title: dirName,
        version: "1.0.0",
        activation: { module: "./activate.ts" },
        ...(options?.withUi
          ? {
              contributes: {
                "sail.ui.config": [{ module: "./ui.tsx" }],
              },
            }
          : {}),
      }
  fs.writeFileSync(path.join(root, "sail.extension.json"), `${JSON.stringify(manifest, null, 2)}\n`)
  return root
}

describe("discoverExtensions / defaultStoredExtensions", () => {
  let extensionsDir = ""

  afterEach(() => {
    if (extensionsDir) {
      fs.rmSync(extensionsDir, { recursive: true, force: true })
    }
  })

  it("returns [] when the extensions directory is missing", () => {
    expect(discoverExtensions(path.join(os.tmpdir(), "no-such-extensions-dir"))).toEqual([])
  })

  it("discovers valid packages and seeds stored extensions", () => {
    extensionsDir = makeTempDir("sail-ext-disc-")
    writeExtension(extensionsDir, "alpha")
    writeExtension(extensionsDir, "beta", { withUi: true })
    fs.writeFileSync(path.join(extensionsDir, "readme.txt"), "skip me")
    fs.mkdirSync(path.join(extensionsDir, "empty"))

    const found = discoverExtensions(extensionsDir)
    expect(found.map(d => d.dirName)).toEqual(["alpha", "beta"])

    const seed = defaultStoredExtensions({
      extensionsDir,
      inactiveIds: new Set(["sail.beta"]),
    })
    expect(seed).toEqual([
      { url: "/extensions/alpha/sail.extension.json", active: true },
      { url: "/extensions/beta/sail.extension.json", active: false },
    ])
  })

  it("throws on invalid manifests", () => {
    extensionsDir = makeTempDir("sail-ext-bad-")
    writeExtension(extensionsDir, "bad", { invalid: true })
    expect(() => discoverExtensions(extensionsDir)).toThrow(/Invalid sail.extension.json/)
  })
})

describe("extensions.json helpers", () => {
  let hostRoot = ""

  afterEach(() => {
    if (hostRoot) {
      fs.rmSync(hostRoot, { recursive: true, force: true })
    }
  })

  it("writes, reads, and ensures the host list", () => {
    hostRoot = makeTempDir("sail-ext-json-")
    const filePath = extensionsJsonPath(hostRoot)
    const seed = [{ url: "/extensions/demo/sail.extension.json", active: true }]

    expect(ensureExtensionsJson(filePath, seed)).toEqual(seed)
    expect(readExtensionsJson(filePath)).toEqual(seed)

    writeExtensionsJson(filePath, [
      { url: "/extensions/demo/sail.extension.json", active: false },
      { url: "/extensions/fdc3/sail.extension.json", active: true },
    ])
    expect(ensureExtensionsJson(filePath, seed)).toEqual([
      { url: "/extensions/demo/sail.extension.json", active: false },
      { url: "/extensions/fdc3/sail.extension.json", active: true },
    ])

    expect(
      loadActiveExtensionManifestUrlsFromDisk({
        hostRoot,
        seed,
        baseOrigin: "http://localhost:5173",
      }),
    ).toEqual(["http://localhost:5173/extensions/fdc3/sail.extension.json"])
  })

  it("rejects invalid JSON lists", () => {
    hostRoot = makeTempDir("sail-ext-json-bad-")
    const filePath = extensionsJsonPath(hostRoot)
    fs.writeFileSync(filePath, '{"nope":true}\n')
    expect(() => readExtensionsJson(filePath)).toThrow(/Invalid extensions.json/)
    expect(() => writeExtensionsJson(filePath, [{ url: 1 } as never])).toThrow(
      /not StoredExtension/,
    )
  })
})

describe("vite plugin helpers", () => {
  let extensionsDir = ""
  let hostRoot = ""

  afterEach(() => {
    if (extensionsDir) fs.rmSync(extensionsDir, { recursive: true, force: true })
    if (hostRoot) fs.rmSync(hostRoot, { recursive: true, force: true })
  })

  it("rewrites module paths for dist manifests", () => {
    expect(rewriteModuleExt("./activate.ts")).toBe("./activate.js")
    expect(rewriteModuleExt("./ui.tsx")).toBe("./ui.js")
    expect(rewriteModuleExt("./already.js")).toBe("./already.js")

    const rewritten = rewriteManifestForDist({
      id: "sail.demo",
      title: "Demo",
      version: "1.0.0",
      activation: { module: "./activate.ts" },
      contributes: {
        "sail.ui.config": [{ module: "./ui.tsx", title: "Config" }],
      },
    })
    expect(rewritten.activation.module).toBe("./activate.js")
    expect(rewritten.contributes?.["sail.ui.config"]?.[0]?.module).toBe("./ui.js")
  })

  it("collects rollup entries and writeBundle emits rewritten manifests", () => {
    extensionsDir = makeTempDir("sail-ext-entries-")
    hostRoot = makeTempDir("sail-ext-host-")
    writeExtension(extensionsDir, "demo", { withUi: true })

    const entries = collectModuleEntries(extensionsDir)
    expect(entries.map(e => e.name).sort()).toEqual([
      "extensions/demo/activate",
      "extensions/demo/ui",
    ])

    const plugin = createExtensionsJsonVitePlugin({
      root: hostRoot,
      extensionsDir,
    })
    const outDir = path.join(hostRoot, "dist")
    asHookFn<[unknown], void>(plugin.configResolved)({
      root: hostRoot,
      build: { outDir: "dist" },
    })
    asHookFn<[], void>(plugin.buildStart)()
    expect(fs.existsSync(extensionsJsonPath(hostRoot))).toBe(true)

    asHookFn<[unknown, unknown], void>(plugin.writeBundle)({}, {})
    const rewrittenPath = path.join(outDir, "extensions", "demo", "sail.extension.json")
    expect(fs.existsSync(rewrittenPath)).toBe(true)
    const rewritten = JSON.parse(fs.readFileSync(rewrittenPath, "utf8")) as {
      activation: { module: string }
    }
    expect(rewritten.activation.module).toBe("./activate.js")
    expect(fs.existsSync(path.join(outDir, "extensions.json"))).toBe(true)
  })

  it("collectModuleEntries rejects escaping module paths", () => {
    extensionsDir = makeTempDir("sail-ext-escape-")
    const root = path.join(extensionsDir, "evil")
    fs.mkdirSync(root, { recursive: true })
    fs.writeFileSync(
      path.join(root, "sail.extension.json"),
      JSON.stringify({
        id: "sail.evil",
        title: "evil",
        version: "1.0.0",
        activation: { module: "../outside.ts" },
      }),
    )
    expect(() => collectModuleEntries(extensionsDir)).toThrow(/escapes package root/)
  })
})
