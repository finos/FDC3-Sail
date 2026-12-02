import { afterEach, describe, expect, it, vi } from "vite-plus/test"
import {
  extensionsJsonPublicPath,
  loadActiveExtensionManifestUrls,
  resolveHostBasePath,
} from "../load-host-extensions"

describe("extensionsJsonPublicPath / resolveHostBasePath", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("joins BASE_URL-style prefixes with extensions.json", () => {
    expect(extensionsJsonPublicPath("/")).toBe("/extensions.json")
    expect(extensionsJsonPublicPath("/sail-finance/")).toBe("/sail-finance/extensions.json")
    expect(extensionsJsonPublicPath("/sail-one")).toBe("/sail-one/extensions.json")
  })

  it("infers /sail-finance/ from location.pathname when no explicit base", () => {
    vi.stubGlobal("location", { pathname: "/sail-finance/index.html", origin: "https://x" })
    expect(resolveHostBasePath()).toBe("/sail-finance/")
    expect(extensionsJsonPublicPath()).toBe("/sail-finance/extensions.json")
  })
})

describe("loadActiveExtensionManifestUrls", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("fetches under the provided basePath", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve([
            { url: "/sail-finance/extensions/demo/sail.extension.json", active: true },
          ]),
      }),
    )
    vi.stubGlobal("fetch", fetchMock)

    const urls = await loadActiveExtensionManifestUrls({
      basePath: "/sail-finance/",
      baseOrigin: "https://fdc3-sail.finos.org",
    })

    expect(fetchMock).toHaveBeenCalledWith(
      "https://fdc3-sail.finos.org/sail-finance/extensions.json",
      expect.objectContaining({ cache: "no-store" }),
    )
    expect(urls).toEqual([
      "https://fdc3-sail.finos.org/sail-finance/extensions/demo/sail.extension.json",
    ])
  })
})
