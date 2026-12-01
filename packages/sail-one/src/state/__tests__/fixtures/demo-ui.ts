import type { SailExtensionUI } from "@finos/sail-extension/ui"

const demoUi: SailExtensionUI = {
  id: "demo-config",
  title: "Demo Config",
  type: "sail.ui.config",
  mount() {
    return () => {}
  },
}

export default demoUi
