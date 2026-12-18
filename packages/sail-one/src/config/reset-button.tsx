import { RotateCcw } from "lucide-react"
import styles from "./styles.module.css"
import { confirmAndResetSailState } from "../state/reset-state"

/** Clears this shell's stored state and reloads Sail with its defaults (#259). */
export function ResetStateButton() {
  return (
    <button
      type="button"
      className={styles.resetButton}
      title="Clear stored Sail settings and reload with the defaults"
      onClick={() => {
        confirmAndResetSailState().catch((e: unknown) => {
          console.error("Error resetting Sail state", e)
        })
      }}
    >
      <RotateCcw aria-hidden strokeWidth={2} />
      Reset Sail State
    </button>
  )
}
