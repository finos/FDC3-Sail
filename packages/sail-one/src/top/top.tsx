import { LayoutGrid, Settings as SettingsIcon } from "lucide-react"
import { publicAsset } from "../public-asset"
import styles from "./styles.module.css"

export const Logo = ({ tone = "light" }: { tone?: "light" | "dark" }) => {
  return (
    <div className={`${styles.logo} ${tone === "dark" ? styles.logoOnDark : ""}`}>
      <img src={publicAsset("icons/logo/logo.svg")} className={styles.logoImage} alt="" />
      <p className={styles.logoTextThin}>FINOS</p>
      <p className={styles.logoTextBold}>Sail</p>
    </div>
  )
}

export const OpenAppButton = ({ onClick }: { onClick: () => void }) => {
  return (
    <button type="button" className={styles.openAppButton} onClick={onClick} aria-label="Apps">
      <LayoutGrid className={styles.toolbarIcon} aria-hidden strokeWidth={2.25} />
      Apps
    </button>
  )
}

export const Settings = ({ onClick }: { onClick: () => void }) => {
  return (
    <button
      type="button"
      className={styles.settingsButton}
      onClick={onClick}
      aria-label="Settings"
      title="Settings"
    >
      <SettingsIcon className={styles.toolbarIcon} aria-hidden strokeWidth={2} />
    </button>
  )
}
