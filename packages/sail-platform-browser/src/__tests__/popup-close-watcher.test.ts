import { afterEach, describe, expect, it, vi } from "vite-plus/test"
import { createPopupCloseWatcher } from "../popup-close-watcher"

describe("createPopupCloseWatcher", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("notifies when a registered popup closes", () => {
    vi.useFakeTimers()
    const onPopupClosed = vi.fn()
    const popup = { closed: false, name: "win-a" } as Window
    const watcher = createPopupCloseWatcher({ onPopupClosed, pollIntervalMs: 50 })

    watcher.registerPopup("inst-1", popup)
    expect(watcher.hasPopup("inst-1")).toBe(true)
    expect(watcher.findInstanceIdForPopup(popup)).toBe("inst-1")
    expect(watcher.findRegisteredIdsForWindowName("win-a")).toEqual(["inst-1"])

    Object.defineProperty(popup, "closed", { value: true, configurable: true })
    vi.advanceTimersByTime(50)

    expect(onPopupClosed).toHaveBeenCalledWith("inst-1")
    expect(watcher.hasPopup("inst-1")).toBe(false)
    watcher.stop()
  })

  it("closes and remaps popups", () => {
    const popup = {
      closed: false,
      name: "pending",
      close() {
        Object.defineProperty(this, "closed", { value: true, configurable: true })
      },
    } as Window

    const watcher = createPopupCloseWatcher({
      onPopupClosed: () => {},
      closeWindow: (windowRef, _instanceId) => {
        windowRef.close()
        return windowRef.closed
      },
    })

    watcher.registerPopup("temp", popup)
    expect(watcher.remapPopupByWindow(popup, "validated")).toBe(true)
    expect(watcher.findInstanceIdForPopup(popup)).toBe("validated")
    expect(watcher.closePopup("validated")).toBe(true)
    expect(watcher.hasPopup("validated")).toBe(false)
    expect(watcher.closePopupForInstance("missing")).toBe(false)
    watcher.stop()
  })

  it("unregisterPopup stops polling when empty", () => {
    vi.useFakeTimers()
    const popup = { closed: false, name: "x" } as Window
    const watcher = createPopupCloseWatcher({
      onPopupClosed: () => {},
      pollIntervalMs: 25,
    })
    watcher.registerPopup("a", popup)
    watcher.unregisterPopup("a")
    Object.defineProperty(popup, "closed", { value: true, configurable: true })
    vi.advanceTimersByTime(100)
    watcher.stop()
  })
})
