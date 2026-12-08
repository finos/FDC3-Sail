#!/usr/bin/env node
/**
 * Start `@robmoffat/fdc3-conformance` and rewrite hardcoded `localhost:3001`
 * AppD / asset URLs to the actual listen port (AppD ships absolute :3001 links).
 *
 * Directory JSON is normalized back to `:3001` before rewrite and on shutdown so
 * a SIGKILL'd previous run cannot leave node_modules permanently patched.
 */
import { spawn } from "node:child_process"
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

const version = process.argv[2] === "2.2" ? "2.2" : "3.0"
const port = Number(process.env.PORT ?? 3001)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`PORT must be 1–65535 (received ${process.env.PORT})`)
  process.exit(1)
}

const require = createRequire(import.meta.url)
const pkgName =
  version === "2.2" ? "@robmoffat/fdc3-conformance-2.2" : "@robmoffat/fdc3-conformance-3.0"
const packageRoot = path.dirname(require.resolve(`${pkgName}/package.json`))
const directoriesDir = path.join(packageRoot, "dist", "directories")

const LOCALHOST_PORT = /localhost:\d+/g

function directoryFiles() {
  return readdirSync(directoriesDir)
    .filter(name => name.endsWith(".json"))
    .map(name => path.join(directoriesDir, name))
}

/** Canonical packaged form uses absolute localhost:3001 links. */
function normalizeToPackagedUrls() {
  for (const filePath of directoryFiles()) {
    const original = readFileSync(filePath, "utf8")
    const normalized = original.replaceAll(LOCALHOST_PORT, "localhost:3001")
    if (normalized !== original) {
      writeFileSync(filePath, normalized)
    }
  }
}

function applyListenPort() {
  if (port === 3001) {
    return
  }
  for (const filePath of directoryFiles()) {
    const original = readFileSync(filePath, "utf8")
    const updated = original.replaceAll("localhost:3001", `localhost:${port}`)
    if (updated !== original) {
      writeFileSync(filePath, updated)
    }
  }
}

normalizeToPackagedUrls()
applyListenPort()

const bin = path.join(packageRoot, "bin", "serve.mjs")
const child = spawn(process.execPath, [bin], {
  env: { ...process.env, PORT: String(port) },
  stdio: "inherit",
})

const shutdown = signal => {
  try {
    normalizeToPackagedUrls()
  } catch {
    // best-effort
  }
  if (!child.killed) {
    child.kill(signal)
  }
}

process.on("SIGINT", () => shutdown("SIGINT"))
process.on("SIGTERM", () => shutdown("SIGTERM"))
process.on("SIGHUP", () => shutdown("SIGHUP"))
process.on("exit", () => {
  try {
    normalizeToPackagedUrls()
  } catch {
    // best-effort
  }
})

child.on("exit", code => {
  normalizeToPackagedUrls()
  process.exit(code ?? 1)
})
