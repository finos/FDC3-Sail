import { createLocalStorage, type SailStorage } from "@finos/sail-platform"
import { STORAGE_CONFIG } from "./client-state"

export const RESET_CONFIRM_MESSAGE =
  "Reset Sail? This removes your tabs, open apps, directories and custom apps, " +
  "then reloads Sail with the default settings."

type ResetDeps = {
  /** Storage holding the shell's state. Defaults to the `sail_one_` localStorage scope. */
  storage?: SailStorage
  /** Asks the user to confirm. Defaults to `window.confirm`. */
  confirm?: (message: string) => boolean
  /** Restarts the shell from the cleared storage. Defaults to reloading the page. */
  reload?: () => void
}

/**
 * Remove everything this shell has stored (the `sail_one_config` entry and any
 * other `sail_one_` keys).
 *
 * The in-memory client state, the Desktop Agent and open apps still hold the
 * old values afterwards, so callers should reload straight after.
 */
export async function clearSailState(
  storage: SailStorage = createLocalStorage(STORAGE_CONFIG),
): Promise<void> {
  const keys = await storage.list()
  for (const key of keys) {
    await storage.remove(key)
  }
}

/**
 * Ask for confirmation, then clear stored state and reload so Sail starts from
 * its defaults. Fixes out-of-date browser state after Sail changes its defaults
 * (#259) without needing the browser console.
 *
 * @returns `true` if the state was cleared.
 */
export async function confirmAndResetSailState({
  storage,
  confirm = message => window.confirm(message),
  reload = () => window.location.reload(),
}: ResetDeps = {}): Promise<boolean> {
  if (!confirm(RESET_CONFIRM_MESSAGE)) {
    return false
  }
  await clearSailState(storage)
  reload()
  return true
}
