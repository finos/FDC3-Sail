import {
  activeManifestUrls,
  EXTENSIONS_JSON_FILENAME,
  isStoredExtensionList,
  type StoredExtension,
} from "./stored-extension"

export type LoadActiveExtensionManifestUrlsOptions = {
  /** Origin for Node fetch of path-absolute URLs (e.g. http://localhost:8090). */
  baseOrigin?: string
  /**
   * Host public path prefix (Vite `BASE_URL`), e.g. `/` or `/sail-finance/`.
   * Prefer passing this from the host so subdirectory deploys resolve correctly
   * even when this module is loaded from a prebuilt `dist/`.
   */
  basePath?: string
}

async function fetchJsonList(url: string): Promise<StoredExtension[] | null> {
  try {
    const res = await fetch(url, { cache: "no-store" })
    if (!res.ok) {
      return null
    }
    const raw: unknown = await res.json()
    return isStoredExtensionList(raw) ? raw : null
  } catch {
    return null
  }
}

function normalizeBasePath(base: string): string {
  return base.endsWith("/") ? base : `${base}/`
}

function viteBasePath(): string | undefined {
  const env = (import.meta as ImportMeta & { env?: Record<string, unknown> }).env
  const base = env?.BASE_URL
  return typeof base === "string" && base.length > 0 ? normalizeBasePath(base) : undefined
}

function locationShellBasePath(): string | undefined {
  if (typeof globalThis === "undefined" || !("location" in globalThis)) {
    return undefined
  }
  const pathname = (globalThis as { location?: { pathname?: string } }).location?.pathname ?? ""
  const match = pathname.match(/^\/(sail-finance|sail-one)(?:\/|$)/)
  return match ? `/${match[1]}/` : undefined
}

/**
 * Resolve the host public base for `extensions.json`.
 * Order: explicit option → shell path from `location` when Vite base is still `/`
 * → Vite `BASE_URL` → `/`.
 */
export function resolveHostBasePath(explicit?: string): string {
  if (typeof explicit === "string" && explicit.length > 0) {
    return normalizeBasePath(explicit)
  }

  const viteBase = viteBasePath()
  const fromLocation = locationShellBasePath()
  // Docs static hosting often loads a prebuilt library whose Vite BASE_URL is
  // still `/`; prefer the browser path when we are clearly under a shell prefix.
  if (fromLocation && (!viteBase || viteBase === "/")) {
    return fromLocation
  }
  return viteBase ?? "/"
}

/**
 * Path to host `extensions.json`, respecting a subdirectory deploy base
 * (e.g. `/sail-finance/extensions.json` when `basePath` is `/sail-finance/`).
 */
export function extensionsJsonPublicPath(basePath = resolveHostBasePath()): string {
  return `${normalizeBasePath(basePath)}${EXTENSIONS_JSON_FILENAME}`
}

/**
 * Load host `extensions.json` (HTTP) and return active manifest URLs for `registry.load`.
 * Browser hosts use this. Node hosts should prefer
 * `loadActiveExtensionManifestUrlsFromDisk` from `@finos/sail-extension-server`.
 */
export async function loadActiveExtensionManifestUrls(
  options: LoadActiveExtensionManifestUrlsOptions = {},
): Promise<string[]> {
  const path = extensionsJsonPublicPath(resolveHostBasePath(options.basePath))
  const url = options.baseOrigin ? new URL(path, options.baseOrigin).href : path
  const list = await fetchJsonList(url)
  if (!list) {
    throw new Error(
      `Could not load host extensions.json at ${url} (is the Sail extensions Vite plugin enabled, or was the shell built with SAIL_PUBLIC_BASE?)`,
    )
  }
  return activeManifestUrls(list, { baseOrigin: options.baseOrigin })
}
