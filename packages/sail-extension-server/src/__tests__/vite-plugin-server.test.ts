import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vite-plus/test"
import type { IncomingMessage, ServerResponse } from "node:http"

import { createExtensionsJsonVitePlugin } from "../vite-plugin"
import { extensionsJsonPath } from "../extensions-json"
import { asHookFn } from "./plugin-test-utils"

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function writeExtension(extensionsDir: string, dirName: string): void {
  const root = path.join(extensionsDir, dirName)
  fs.mkdirSync(root, { recursive: true })
  fs.writeFileSync(path.join(root, "activate.ts"), "export function activate() { return {} }\n")
  fs.writeFileSync(
    path.join(root, "sail.extension.json"),
    `${JSON.stringify(
      {
        id: `sail.${dirName}`,
        title: dirName,
        version: "1.0.0",
        activation: { module: "./activate.ts" },
      },
      null,
      2,
    )}\n`,
  )
}

type MockRes = {
  statusCode: number
  body: string
  headers: Record<string, string>
  setHeader: (name: string, value: string) => void
  end: (chunk?: string | Buffer) => void
}

function createMockRes(onEnd: () => void): MockRes {
  const headers: Record<string, string> = {}
  return {
    statusCode: 200,
    body: "",
    headers,
    setHeader(name: string, value: string) {
      headers[name] = value
    },
    end(chunk?: string | Buffer) {
      if (chunk !== undefined) {
        this.body = typeof chunk === "string" ? chunk : chunk.toString("utf8")
      }
      onEnd()
    },
  }
}

async function invoke(
  middleware: (req: IncomingMessage, res: ServerResponse, next: () => void) => void,
  req: Partial<IncomingMessage>,
): Promise<{ res: MockRes; next: ReturnType<typeof vi.fn> }> {
  const next = vi.fn()
  let resolve!: () => void
  const done = new Promise<void>(r => {
    resolve = r
  })
  const res = createMockRes(resolve)
  middleware(req as IncomingMessage, res as unknown as ServerResponse, () => {
    next()
    resolve()
  })
  await done
  return { res, next }
}

describe("createExtensionsJsonVitePlugin server middleware", () => {
  let extensionsDir = ""
  let hostRoot = ""

  afterEach(() => {
    if (extensionsDir) fs.rmSync(extensionsDir, { recursive: true, force: true })
    if (hostRoot) fs.rmSync(hostRoot, { recursive: true, force: true })
  })

  it("merges fs.allow, seeds extensions.json, and serves list + extension files", async () => {
    extensionsDir = makeTempDir("sail-ext-mw-")
    hostRoot = makeTempDir("sail-ext-host-mw-")
    writeExtension(extensionsDir, "demo")

    const plugin = createExtensionsJsonVitePlugin({
      root: hostRoot,
      extensionsDir,
    })

    const configResult = asHookFn<[unknown], { server?: { fs?: { allow?: string[] } } }>(
      plugin.config,
    )({
      server: { fs: { allow: ["/already"] } },
    })
    expect(configResult.server?.fs?.allow).toEqual(
      expect.arrayContaining([hostRoot, extensionsDir, "/already"]),
    )

    asHookFn<[unknown], void>(plugin.configResolved)({
      root: hostRoot,
      build: { outDir: "dist" },
    })
    asHookFn<[], void>(plugin.buildStart)()

    const middlewares: Array<
      (req: IncomingMessage, res: ServerResponse, next: () => void) => void
    > = []
    const transformRequest = vi.fn(() => Promise.resolve({ code: "export const ok = 1" }))
    asHookFn<[unknown], void>(plugin.configureServer)({
      middlewares: { use: (fn: (typeof middlewares)[number]) => middlewares.push(fn) },
      transformRequest,
    })

    expect(middlewares).toHaveLength(1)
    const mw = middlewares[0]!

    const getList = await invoke(mw, { url: "/extensions.json", method: "GET" })
    expect(getList.res.statusCode).toBe(200)
    expect(JSON.parse(getList.res.body)).toEqual([
      { url: "/extensions/demo/sail.extension.json", active: true },
    ])

    const headList = await invoke(mw, { url: "/extensions.json", method: "HEAD" })
    expect(headList.res.statusCode).toBe(200)
    expect(headList.res.body).toBe("")

    const manifest = await invoke(mw, {
      url: "/extensions/demo/sail.extension.json",
      method: "GET",
    })
    expect(manifest.res.statusCode).toBe(200)
    const manifestBody = JSON.parse(manifest.res.body) as { id: string }
    expect(manifestBody.id).toBe("sail.demo")

    const moduleGet = await invoke(mw, {
      url: "/extensions/demo/activate.ts",
      method: "GET",
    })
    expect(moduleGet.res.statusCode).toBe(200)
    expect(moduleGet.res.body).toContain("export const ok = 1")
    expect(transformRequest).toHaveBeenCalled()

    const forbidden = await invoke(mw, {
      url: "/extensions/../secret.txt",
      method: "GET",
    })
    expect(forbidden.res.statusCode).toBe(403)

    const missing = await invoke(mw, {
      url: "/extensions/demo/missing.ts",
      method: "GET",
    })
    expect(missing.next).toHaveBeenCalled()

    const passthrough = await invoke(mw, { url: "/other", method: "GET" })
    expect(passthrough.next).toHaveBeenCalled()
  })

  it("returns 500 when extensions.json cannot be read", async () => {
    extensionsDir = makeTempDir("sail-ext-mw-err-")
    hostRoot = makeTempDir("sail-ext-host-err-")
    writeExtension(extensionsDir, "demo")

    const plugin = createExtensionsJsonVitePlugin({
      root: hostRoot,
      extensionsDir,
      seed: [{ url: "/extensions/demo/sail.extension.json", active: true }],
    })
    asHookFn<[], void>(plugin.buildStart)()

    const middlewares: Array<
      (req: IncomingMessage, res: ServerResponse, next: () => void) => void
    > = []
    asHookFn<[unknown], void>(plugin.configureServer)({
      middlewares: { use: (fn: (typeof middlewares)[number]) => middlewares.push(fn) },
      transformRequest: () => Promise.resolve(null),
    })

    // Corrupt after configureServer seeded a valid file.
    fs.writeFileSync(extensionsJsonPath(hostRoot), "{broken\n")

    const { res } = await invoke(middlewares[0]!, { url: "/extensions.json", method: "GET" })
    expect(res.statusCode).toBe(500)
  })

  it("options() merges rollup inputs and outputOptions renames extension chunks", () => {
    extensionsDir = makeTempDir("sail-ext-opts-")
    hostRoot = makeTempDir("sail-ext-host-opts-")
    writeExtension(extensionsDir, "demo")

    const plugin = createExtensionsJsonVitePlugin({
      root: hostRoot,
      extensionsDir,
    })

    type OptionsResult = {
      input?: Record<string, string>
      preserveEntrySignatures?: string
    }
    const withObject = asHookFn<[unknown], OptionsResult>(plugin.options)({
      input: { app: "/app.js" },
    })
    expect(withObject.input?.app).toBe("/app.js")
    expect(withObject.input?.["extensions/demo/activate"]).toContain("activate.ts")
    expect(withObject.preserveEntrySignatures).toBe("exports-only")

    const withString = asHookFn<[unknown], OptionsResult>(plugin.options)({
      input: "/index.html",
    })
    expect(withString.input).toMatchObject({ main: "/index.html" })

    const withArray = asHookFn<[unknown], OptionsResult>(plugin.options)({
      input: ["/a.html", "/b.html"],
    })
    expect(withArray.input).toMatchObject({ html0: "/a.html", html1: "/b.html" })

    const output = asHookFn<[unknown], { entryFileNames: (chunk: { name: string }) => string }>(
      plugin.outputOptions,
    )({ entryFileNames: "assets/[name].js" })
    expect(output.entryFileNames({ name: "extensions/demo/activate" })).toBe(
      "extensions/demo/activate.js",
    )
    expect(output.entryFileNames({ name: "main" })).toBe("assets/[name].js")
  })
})
