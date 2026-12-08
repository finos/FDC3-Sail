import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import type { DirectoryApp } from "@finos/sail-headless-agent"
import {
  checkDuplicateId,
  collectKnownContextTypes,
  collectKnownIntentNames,
  convertEnhancedToDirectoryApp,
  convertEnhancedToDirectoryApps,
  convertFromDirectoryApp,
  convertFromDirectoryApps,
  DEFAULT_APP_ICON,
  DEFAULT_APP_SCREENSHOT,
  newEnhancedApp,
  validateEditableApp,
} from "../customAppModel"
import { readFileAsDataUrl, uploadImageFile } from "../fileUploadService"
import {
  hasValidationErrors,
  MAX_IMAGE_FILE_BYTES,
  validateApp,
  validateAppId,
  validateImageFile,
  validateImageUrl,
  validatePublisher,
  validateTitle,
  validateUrl,
  validateVersion,
} from "../validation"

describe("validation utilities (Issue #177)", () => {
  it("requires non-empty appId, title, publisher, and version without arbitrary restrictions", () => {
    expect(validateAppId("").isValid).toBe(false)
    expect(validateAppId("   ").isValid).toBe(false)
    expect(validateAppId("a").isValid).toBe(true)
    expect(validateAppId("my app v2!").isValid).toBe(true)

    expect(validateTitle("").isValid).toBe(false)
    expect(validateTitle("X").isValid).toBe(true)

    expect(validatePublisher("").isValid).toBe(false)
    expect(validatePublisher("F").isValid).toBe(true)

    expect(validateVersion("").isValid).toBe(false)
    expect(validateVersion("1.0").isValid).toBe(true)
    expect(validateVersion("1.2.5 (BETA)").isValid).toBe(true)
  })

  it("validates web vs native URLs", () => {
    expect(validateUrl("", "native").isValid).toBe(true)
    expect(validateUrl("not-a-url", "native").isValid).toBe(true)

    expect(validateUrl("", "web").isValid).toBe(false)
    expect(validateUrl("not-a-url", "web").isValid).toBe(false)
    expect(validateUrl("ftp://example.com", "web").isValid).toBe(false)
    expect(validateUrl("https://example.com/app", "web").isValid).toBe(true)
    expect(validateUrl("http://localhost:3000", "web").isValid).toBe(true)
  })

  it("caps uploaded images at 500KB and validates image MIME types", () => {
    const validPng = new File([new Uint8Array(1024)], "icon.png", { type: "image/png" })
    expect(validateImageFile(validPng).isValid).toBe(true)

    const validSvg = new File(["<svg/>"], "icon.svg", { type: "image/svg+xml" })
    expect(validateImageFile(validSvg).isValid).toBe(true)

    const exactLimit = new File([new Uint8Array(MAX_IMAGE_FILE_BYTES)], "max.png", {
      type: "image/png",
    })
    expect(validateImageFile(exactLimit).isValid).toBe(true)

    const oversized = new File([new Uint8Array(600 * 1024)], "big.png", {
      type: "image/png",
    })
    const oversizedResult = validateImageFile(oversized)
    expect(oversizedResult.isValid).toBe(false)
    expect(oversizedResult.error).toContain("500KB")

    const notImage = new File(["hello"], "notes.txt", { type: "text/plain" })
    expect(validateImageFile(notImage).isValid).toBe(false)

    const unsupportedImage = new File(["bmp"], "old.bmp", { type: "image/bmp" })
    expect(validateImageFile(unsupportedImage).isValid).toBe(false)
  })

  it("validates image URLs and relative asset paths", () => {
    expect(validateImageUrl("").isValid).toBe(false)
    expect(validateImageUrl("/icons/control/choose-app.svg").isValid).toBe(true)
    expect(validateImageUrl("https://example.com/icon.png").isValid).toBe(true)
    expect(validateImageUrl("http://localhost:3000/icon.png").isValid).toBe(true)
    expect(validateImageUrl("data:image/png;base64,AAAA").isValid).toBe(true)
    expect(validateImageUrl("javascript:alert(1)").isValid).toBe(false)
    expect(validateImageUrl("data:text/html,<script>").isValid).toBe(false)
    expect(validateImageUrl("not a url").isValid).toBe(false)
  })

  it("validates complete app configurations and detects error maps", () => {
    const validErrors = validateApp({
      id: "trade-station",
      title: "Trade Station",
      type: "web",
      url: "https://trade.example.com",
      publisher: "FINOS",
      version: "1.2.5 (BETA)",
    })
    expect(hasValidationErrors(validErrors)).toBe(false)

    const invalidErrors = validateApp({
      id: "",
      title: "",
      type: "web",
      url: "bad",
      publisher: "",
      version: "",
    })
    expect(hasValidationErrors(invalidErrors)).toBe(true)
    expect(invalidErrors.appId).toBeDefined()
    expect(invalidErrors.title).toBeDefined()
    expect(invalidErrors.url).toBeDefined()
    expect(invalidErrors.publisher).toBeDefined()
    expect(invalidErrors.version).toBeDefined()
  })
})

describe("fileUploadService (Issue #177)", () => {
  const OriginalFileReader = globalThis.FileReader

  afterEach(() => {
    globalThis.FileReader = OriginalFileReader
    vi.restoreAllMocks()
  })

  it("uploads a valid image file to a data URL", async () => {
    const file = new File([new Uint8Array([137, 80, 78, 71])], "icon.png", {
      type: "image/png",
    })
    const result = await uploadImageFile(file)
    expect(result.success).toBe(true)
    expect(result.type).toBe("image/png")
    expect(result.url).toMatch(/^data:image\/png;base64,/)
  })

  it("rejects files over 500KB without reading", async () => {
    const oversized = new File([new Uint8Array(600 * 1024)], "big.png", {
      type: "image/png",
    })
    const result = await uploadImageFile(oversized)
    expect(result.success).toBe(false)
    expect(result.error).toContain("500KB")
  })

  it("handles FileReader errors and non-string results gracefully", async () => {
    class FailingReader {
      result: string | ArrayBuffer | null = null
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      readAsDataURL() {
        this.onerror?.()
      }
    }
    globalThis.FileReader = FailingReader as unknown as typeof FileReader
    const file = new File(["x"], "icon.png", { type: "image/png" })
    const failed = await uploadImageFile(file)
    expect(failed.success).toBe(false)
    expect(failed.error).toBe("Failed to read file")

    class NonStringReader {
      result: string | ArrayBuffer | null = new ArrayBuffer(4)
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      readAsDataURL() {
        this.onload?.()
      }
    }
    globalThis.FileReader = NonStringReader as unknown as typeof FileReader
    await expect(readFileAsDataUrl(file)).rejects.toThrow("Failed to read file")
  })
})

describe("customAppModel helpers", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("creates new enhanced apps with unique rowIds and defaults", () => {
    const a = newEnhancedApp()
    const b = newEnhancedApp()
    expect(a.rowId).not.toBe(b.rowId)
    expect(a.id).toMatch(/^app-/)
    expect(a.type).toBe("web")
    expect(a.version).toBe("1.0.0")
    expect(a.icons[0]?.src).toBe(DEFAULT_APP_ICON)
    expect(a.screenshots[0]?.src).toBe(DEFAULT_APP_SCREENSHOT)
  })

  it("detects duplicate IDs cleanly while ignoring blank IDs", () => {
    const a = { ...newEnhancedApp(), id: "dup-app" }
    const b = { ...newEnhancedApp(), id: "dup-app" }
    const c = { ...newEnhancedApp(), id: "unique-app" }
    const blank1 = { ...newEnhancedApp(), id: "" }
    const blank2 = { ...newEnhancedApp(), id: "   " }

    expect(checkDuplicateId("dup-app", [a, b, c])).toBe(true)
    expect(checkDuplicateId("unique-app", [a, b, c])).toBe(false)
    expect(checkDuplicateId("", [blank1, blank2])).toBe(false)
  })

  it("round-trips DirectoryApp records for web and native apps", () => {
    const webState = validateEditableApp({
      ...newEnhancedApp(),
      id: "chart-app",
      title: "Chart App",
      type: "web",
      url: "https://charts.example.com",
      description: "Financial charts",
      publisher: "FINOS",
      version: "1.2.5 (BETA)",
      categories: ["charts", "analytics"],
      icons: [{ src: "data:image/png;base64,AAA", type: "image/png" }],
      screenshots: [{ src: "https://charts.example.com/ss.png", label: "Main" }],
      intents: [{ name: "ViewChart", contexts: ["fdc3.instrument"] }],
    })

    const nativeState = validateEditableApp({
      ...newEnhancedApp(),
      id: "native-app",
      title: "Native App",
      type: "native",
      url: "",
      path: "/usr/bin/app",
      arguments: "--port 9000",
      publisher: "FINOS",
      version: "2.0",
    })

    const directoryApps = convertEnhancedToDirectoryApps([webState, nativeState])
    expect(directoryApps).toHaveLength(2)
    expect("rowId" in directoryApps[0]!).toBe(false)
    expect(directoryApps[0]!.details).toEqual({ url: "https://charts.example.com" })
    expect(directoryApps[1]!.details).toEqual({
      path: "/usr/bin/app",
      arguments: "--port 9000",
    })

    const defaultNative = convertEnhancedToDirectoryApp({
      ...nativeState,
      path: undefined,
      arguments: undefined,
    })
    expect(defaultNative.details).toEqual({ path: "" })

    const restored = convertFromDirectoryApps(directoryApps)
    expect(restored[0]!.id).toBe("chart-app")
    expect(restored[0]!.intents).toEqual([{ name: "ViewChart", contexts: ["fdc3.instrument"] }])
    expect(restored[1]!.type).toBe("native")
    expect(restored[1]!.path).toBe("/usr/bin/app")
    expect(restored[1]!.arguments).toBe("--port 9000")
  })

  it("fills defaults when converting sparse DirectoryApps", () => {
    const sparse: DirectoryApp = {
      appId: "sparse",
      title: "Sparse",
      type: "web",
      details: { url: "https://sparse.example.com" },
    }
    const converted = convertFromDirectoryApp(sparse)
    expect(converted.publisher).toBe("FINOS")
    expect(converted.version).toBe("1.0.0")
    expect(converted.icons).toEqual([{ src: DEFAULT_APP_ICON }])
    expect(converted.screenshots).toEqual([
      { src: DEFAULT_APP_SCREENSHOT, label: "Default Screenshot" },
    ])
  })

  it("collects unique sorted intents and context types from known apps", () => {
    const knownApps: DirectoryApp[] = [
      {
        appId: "app-1",
        title: "App 1",
        type: "web",
        details: { url: "https://app1.example.com" },
        interop: {
          intents: {
            listensFor: {
              CustomListen: { contexts: ["custom.listenCtx"] },
            },
            raises: {
              CustomRaise: ["custom.raiseCtx"],
            },
          },
          userChannels: {
            broadcasts: ["custom.userBroadcast"],
            listensFor: ["custom.userListen"],
          },
          appChannels: [
            {
              id: "ch1",
              broadcasts: ["custom.appBroadcast"],
              listensFor: ["custom.appListen"],
            },
          ],
        },
      },
    ]

    const intents = collectKnownIntentNames(knownApps, ["ViewChart"])
    expect(intents).toEqual(["CustomListen", "CustomRaise", "ViewChart"])

    const contexts = collectKnownContextTypes(knownApps, ["fdc3.instrument"])
    expect(contexts).toEqual([
      "custom.appBroadcast",
      "custom.appListen",
      "custom.listenCtx",
      "custom.raiseCtx",
      "custom.userBroadcast",
      "custom.userListen",
      "fdc3.instrument",
    ])
  })
})
