import type { SailApp } from "@finos/sail-platform"
import { publicAsset } from "../public-asset"

export const DEFAULT_ICON = publicAsset("icons/control/choose-app.svg")

export function getIcon(a: SailApp | undefined): string {
  return a?.icon || DEFAULT_ICON
}
