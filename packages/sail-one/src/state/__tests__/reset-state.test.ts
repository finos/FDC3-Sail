import { beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { PlatformClientState } from "../client-state"
import { clearSailState, confirmAndResetSailState, RESET_CONFIRM_MESSAGE } from "../reset-state"
import { installLocalStorage } from "./local-storage-mock"

const STORAGE_KEY = "sail_one_config"

describe("reset Sail state (#259)", () => {
  beforeEach(() => {
    installLocalStorage()
  })

  async function saveCustomisedState(): Promise<void> {
    const state = new PlatformClientState()
    await state.load()
    await state.setDirectories([{ label: "Old", url: "https://old.example/v2/apps", active: true }])
    await state.setActiveTabId("Two")
  }

  it("clearSailState removes every sail_one_ key and leaves other keys alone", async () => {
    await saveCustomisedState()
    localStorage.setItem("sail_one_other", "1")
    localStorage.setItem("someone-else", "keep")

    await clearSailState()

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem("sail_one_other")).toBeNull()
    expect(localStorage.getItem("someone-else")).toBe("keep")
  })

  it("Sail loads its defaults again after a reset", async () => {
    await saveCustomisedState()

    await clearSailState()

    const fresh = new PlatformClientState()
    await fresh.load()
    expect(fresh.getActiveTab().id).toBe("One")
    expect(fresh.getDirectories()).toEqual([
      {
        label: "FINOS FDC3 Directory",
        url: "https://directory.fdc3.finos.org/v2/apps",
        active: true,
      },
    ])
  })

  it("clears and reloads once the user confirms", async () => {
    await saveCustomisedState()
    const confirm = vi.fn(() => true)
    const reload = vi.fn()

    const result = await confirmAndResetSailState({ confirm, reload })

    expect(result).toBe(true)
    expect(confirm).toHaveBeenCalledWith(RESET_CONFIRM_MESSAGE)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it("does nothing when the user cancels", async () => {
    await saveCustomisedState()
    const before = localStorage.getItem(STORAGE_KEY)
    const reload = vi.fn()

    const result = await confirmAndResetSailState({ confirm: () => false, reload })

    expect(result).toBe(false)
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before)
    expect(reload).not.toHaveBeenCalled()
  })
})
