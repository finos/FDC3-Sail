import path from "node:path"
import { fileURLToPath } from "node:url"
import { defineConfig, lazyPlugins } from "vite-plus"
import type { Plugin } from "vite-plus"
import react from "@vitejs/plugin-react"
import { globSync } from "node:fs"
import { createExtensionsJsonVitePlugin } from "@finos/sail-extension-server"

const packageRoot = path.dirname(fileURLToPath(import.meta.url))
const extensionsDir = path.resolve(packageRoot, "../../extensions")
/** Docs/site subdirectory deploy (e.g. `/sail-one/`); default `/` for local/dev. */
const publicBase = process.env.SAIL_PUBLIC_BASE || "/"
const outDir = process.env.SAIL_OUT_DIR || "dist"
const extensionsPublicBase = `${publicBase.replace(/\/$/, "")}/extensions`

const mainHtmlPath = `${publicBase.replace(/\/$/, "")}/html/index.html`

/** Vite only auto-serves index.html from the project root; our MPA entry lives under html/. */
function sailOneRootEntry(): Plugin {
  const basePrefix = publicBase.replace(/\/$/, "")
  const rootPathnames = new Set([
    "/",
    "/index.html",
    ...(basePrefix ? [basePrefix, `${basePrefix}/`, `${basePrefix}/index.html`] : []),
  ])
  const rewriteRoot = (url: string | undefined) => {
    if (!url) {
      return url
    }
    // Preserve query/hash so deep-links like `/?appId=Conformance1` still hit the SPA entry.
    const q = url.indexOf("?")
    const h = url.indexOf("#")
    let end = url.length
    if (q >= 0) end = Math.min(end, q)
    if (h >= 0) end = Math.min(end, h)
    const pathname = url.slice(0, end)
    if (rootPathnames.has(pathname)) {
      return `${mainHtmlPath}${url.slice(end)}`
    }
    return url
  }

  return {
    name: "sail-one-root-entry",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = rewriteRoot(req.url)
        next()
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = rewriteRoot(req.url)
        next()
      })
    },
  }
}

export default defineConfig({
  base: publicBase,
  plugins: lazyPlugins(() => [
    react(),
    sailOneRootEntry(),
    createExtensionsJsonVitePlugin({
      root: packageRoot,
      extensionsDir,
      publicBasePath: extensionsPublicBase,
    }),
  ]),
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      "@": path.resolve(packageRoot, "./src"),
      // Prefer workspace TS sources so host builds don't stick to a stale `dist/`.
      "@finos/sail-extension/ui": path.resolve(
        packageRoot,
        "../../packages/sail-extension/src/ui.ts",
      ),
      "@finos/sail-extension": path.resolve(
        packageRoot,
        "../../packages/sail-extension/src/index.ts",
      ),
      // CJS dist is unusable over /@fs from extension modules; compile the TS source as ESM.
      "@finos/sail-headless-agent": path.resolve(
        packageRoot,
        "../../packages/sail-headless-agent/src/index.ts",
      ),
    },
  },
  optimizeDeps: {
    // Keep workspace packages out of pre-bundle so changes in sail-desktop-agent /
    // sail-platform trigger a reload.
    exclude: [
      "@finos/sail-platform",
      "@finos/sail-platform-browser",
      "@finos/sail-extension",
      "@finos/sail-headless-agent",
    ],
  },
  server: {
    port: 8090,
    watch: {
      ignored: [
        "**/node_modules/**",
        "**/.git/**",
        "!**/node_modules/@finos/sail-platform/**",
        "!**/node_modules/@finos/sail-platform-browser/**",
        "!**/node_modules/@finos/sail-extension/**",
      ],
    },
  },
  preview: {
    port: 8090,
  },
  build: {
    outDir,
    cssMinify: false,
    sourcemap: true,
    rollupOptions: {
      input: globSync("html/**/*.html", { cwd: packageRoot }).map(file =>
        path.resolve(packageRoot, file),
      ),
    },
  },
})
