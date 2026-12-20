import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vite-plus/test"
import type { DirectoryApp } from "@finos/sail-browser-agent"
import { ConfigPanel } from "../config"
import { resetSailState } from "../reset-state"
import { PlatformClientState } from "../../state/client-state"
import { installLocalStorage } from "../../state/__tests__/local-storage-mock"

const STORAGE_KEY = "sail_one_config"

const customApps: DirectoryApp[] = [
  {
    appId: "demo",
    name: "Demo",
    title: "Demo",
    type: "web",
    details: { url: "https://app.example/" },
  },
]

describe("reset Sail state", () => {
  beforeEach(() => {
    installLocalStorage()
  })

  it("resetSailState resets client state before reloading", async () => {
    const cs = new PlatformClientState()
    await cs.load()
    await cs.setCustomApps(customApps)
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()

    const reload = vi.fn()
    await resetSailState(cs, reload)

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(cs.getCustomApps()).toEqual([])
    expect(reload).toHaveBeenCalledOnce()
  })

  it("ConfigPanel renders the Reset Sail State button", async () => {
    const cs = new PlatformClientState()
    await cs.load()

    const markup = renderToStaticMarkup(createElement(ConfigPanel, { closeAction: vi.fn(), cs }))

    expect(markup).toContain("Reset Sail State")
    expect(markup).toContain("Clear saved Sail state and reload")
  })
})
