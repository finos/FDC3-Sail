import { describe, expect, it } from "vite-plus/test"
import type { SailExtensionUI } from "../ui"
import {
  isSailExtensionManifest,
  isSailExtensionUI,
  pickActivate,
  pickDeactivate,
  pickSailExtensionUIs,
  resolveExtensionModuleUrl,
} from "../utils"

const ui = (id: string): SailExtensionUI => ({
  id,
  title: id,
  type: "sail.ui.config",
  mount: () => () => {},
})

describe("isSailExtensionManifest", () => {
  it("accepts a minimal valid manifest", () => {
    expect(
      isSailExtensionManifest({
        id: "demo",
        title: "Demo",
        version: "1.0.0",
        activation: { module: "./activate.js" },
      }),
    ).toBe(true)
  })

  it("rejects missing fields and non-objects", () => {
    expect(isSailExtensionManifest(null)).toBe(false)
    expect(isSailExtensionManifest({ id: "x" })).toBe(false)
    expect(
      isSailExtensionManifest({
        id: "demo",
        title: "Demo",
        version: "1.0.0",
        activation: null,
      }),
    ).toBe(false)
  })
})

describe("pickActivate / pickDeactivate", () => {
  it("picks named and default activate exports", () => {
    const activate = () => {}
    expect(pickActivate(activate)).toBe(activate)
    expect(pickActivate({ activate })).toBe(activate)
    expect(pickActivate({ default: activate })).toBe(activate)
    expect(pickActivate({ default: { activate } })).toBe(activate)
    expect(pickActivate({})).toBeUndefined()
    expect(pickActivate(null)).toBeUndefined()
  })

  it("picks named and default deactivate exports", () => {
    const deactivate = () => {}
    expect(pickDeactivate({ deactivate })).toBe(deactivate)
    expect(pickDeactivate({ default: { deactivate } })).toBe(deactivate)
    expect(pickDeactivate({})).toBeUndefined()
    expect(pickDeactivate(null)).toBeUndefined()
  })
})

describe("pickSailExtensionUIs", () => {
  it("collects UI contributions from modules and arrays", () => {
    const a = ui("a")
    const b = ui("b")
    expect(pickSailExtensionUIs(a)).toEqual([a])
    expect(pickSailExtensionUIs([a, b, { nope: true }])).toEqual([a, b])
    expect(pickSailExtensionUIs({ default: a, other: b })).toEqual([a, b])
    expect(pickSailExtensionUIs(null)).toEqual([])
    expect(isSailExtensionUI(a)).toBe(true)
    expect(isSailExtensionUI({})).toBe(false)
  })
})

describe("resolveExtensionModuleUrl", () => {
  it("resolves relative modules against absolute and path-absolute manifests", () => {
    expect(
      resolveExtensionModuleUrl("https://example.test/ext/sail.extension.json", "./activate.js"),
    ).toBe("https://example.test/ext/activate.js")
    expect(resolveExtensionModuleUrl("/extensions/demo/sail.extension.json", "./activate.js")).toBe(
      "http://localhost/extensions/demo/activate.js",
    )
  })
})
