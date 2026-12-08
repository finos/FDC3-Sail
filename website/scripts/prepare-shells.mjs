#!/usr/bin/env node
/**
 * Build sail-finance and sail-one for subdirectory hosting on the docs site,
 * then copy their output into website/static/{sail-finance,sail-one}.
 *
 * Env:
 *   SAIL_OUT_DIR   — Vite outDir for docs builds (default dist-docs)
 *   SKIP_SHELL_BUILD — if "1", only copy existing dist-docs trees
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { spawnSync } from "node:child_process"

const websiteRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const repoRoot = path.resolve(websiteRoot, "..")
const outDirName = process.env.SAIL_OUT_DIR || "dist-docs"
const skipBuild = process.env.SKIP_SHELL_BUILD === "1"

/** @type {Array<{ workspace: string; packageDir: string; sitePath: string; base: string }>} */
const shells = [
  {
    workspace: "@finos/sail-finance",
    packageDir: "packages/sail-finance",
    sitePath: "sail-finance",
    base: "/sail-finance/",
  },
  {
    workspace: "@finos/sail-one",
    packageDir: "packages/sail-one",
    sitePath: "sail-one",
    base: "/sail-one/",
  },
]

function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    env: { ...process.env, ...env },
    stdio: "inherit",
    shell: process.platform === "win32",
  })
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

if (!skipBuild) {
  // Cold CI/Netlify only runs the docs workspace build; package `exports` point
  // at `dist/`. Reuse the root build rather than maintaining a prereq list.
  // Shells are built again below with SAIL_PUBLIC_BASE / SAIL_OUT_DIR.
  console.log("Building workspace packages (npm run build)")
  run("npm", ["run", "build"])
}

for (const shell of shells) {
  const packageRoot = path.join(repoRoot, shell.packageDir)
  const built = path.join(packageRoot, outDirName)
  const dest = path.join(websiteRoot, "static", shell.sitePath)

  if (!skipBuild) {
    // Drop any prior host-local enablement list so the Vite plugin reseeds
    // with subdirectory-prefixed `/…/extensions/…` URLs for this base.
    rmSync(path.join(packageRoot, "extensions.json"), { force: true })
    console.log(`Building ${shell.workspace} → ${outDirName} (base ${shell.base})`)
    run("npm", ["run", "build", "-w", shell.workspace], {
      SAIL_PUBLIC_BASE: shell.base,
      SAIL_OUT_DIR: outDirName,
    })
  }

  if (!existsSync(built)) {
    console.error(`Missing ${built}. Run without SKIP_SHELL_BUILD=1, or build the shell first.`)
    process.exit(1)
  }

  console.log(`Copying ${built} → static/${shell.sitePath}`)
  rmSync(dest, { recursive: true, force: true })
  mkdirSync(path.dirname(dest), { recursive: true })
  cpSync(built, dest, { recursive: true })

  // sail-one's SPA entry lives under html/; add a root index for /sail-one/.
  if (shell.sitePath === "sail-one") {
    const entry = path.join(dest, "html", "index.html")
    if (existsSync(entry)) {
      writeFileSync(
        path.join(dest, "index.html"),
        `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="refresh" content="0; url=./html/index.html" />
    <link rel="canonical" href="./html/index.html" />
    <title>Sail One</title>
    <script>
      location.replace("./html/index.html" + location.search + location.hash)
    </script>
  </head>
  <body>
    <p><a href="./html/index.html">Continue to Sail One</a></p>
  </body>
</html>
`,
      )
    }
  }
}

console.log("Shell endpoints ready under website/static/sail-finance and website/static/sail-one")
