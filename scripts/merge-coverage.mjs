#!/usr/bin/env node
/**
 * Merge Vitest (v8) and Cucumber (c8) LCOV reports into coverage/lcov.info.
 *
 * Cucumber emits paths relative to packages/sail-headless-agent (e.g. SF:src/…).
 * Vitest emits repo-root paths (e.g. SF:packages/sail-platform/src/…). Rewrite
 * the Cucumber records so Codecov and local tooling see one consistent tree.
 *
 * Usage (from repo root, after both suites have written their reports):
 *   node scripts/merge-coverage.mjs
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const vitestLcov = path.join(repoRoot, "coverage", "lcov.info")
const cucumberLcov = path.join(
  repoRoot,
  "packages",
  "sail-headless-agent",
  "coverage",
  "lcov.info",
)
const outLcov = path.join(repoRoot, "coverage", "lcov.info")
const cucumberPrefix = "packages/sail-headless-agent/"

function readRequired(file, label) {
  if (!fs.existsSync(file)) {
    throw new Error(`Missing ${label} coverage report: ${file}`)
  }
  return fs.readFileSync(file, "utf8")
}

function rewriteCucumberLcov(raw) {
  return raw.replace(/^SF:(.*)$/gm, (_match, filePath) => {
    const normalized = filePath.replaceAll("\\", "/")
    if (normalized.startsWith(cucumberPrefix) || path.isAbsolute(normalized)) {
      return `SF:${normalized}`
    }
    // c8 records are relative to the package (src/… or dist/…). Prefer src/.
    const trimmed = normalized.replace(/^\.\//, "")
    return `SF:${cucumberPrefix}${trimmed}`
  })
}

const vitest = readRequired(vitestLcov, "Vitest")
const cucumber = rewriteCucumberLcov(readRequired(cucumberLcov, "Cucumber/c8"))

fs.mkdirSync(path.dirname(outLcov), { recursive: true })
const merged = `${vitest.trimEnd()}\n${cucumber.trimEnd()}\n`
fs.writeFileSync(outLcov, merged)

const vitestFiles = (vitest.match(/^SF:/gm) ?? []).length
const cucumberFiles = (cucumber.match(/^SF:/gm) ?? []).length
console.log(
  `Merged coverage → ${path.relative(repoRoot, outLcov)} ` +
    `(Vitest ${vitestFiles} files + Cucumber ${cucumberFiles} files)`,
)
