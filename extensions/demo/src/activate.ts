import type { SailExtensionContext } from "@finos/sail-extension"
import {
  SAIL_PLATFORM_BUS,
  SAIL_PLATFORM_SESSION,
  type SailPlatformBus,
  type SessionService,
} from "@finos/sail-platform"
import { createMessageCount, SAIL_DEMO_MESSAGE_COUNT } from "./api"
import {
  DEMO_DEFAULT_SETTINGS,
  DEMO_EXTENSION_ID,
  DEMO_SETTINGS_KEY,
  type DemoSettings,
} from "./settings"

/**
 * Log bus traffic (settings from extension storage) and publish a message-count
 * capability for other extensions.
 */
export async function activate(ctx: SailExtensionContext) {
  const bus = ctx.getExport<SailPlatformBus>(SAIL_PLATFORM_BUS)
  const sessions = ctx.getExport<SessionService>(SAIL_PLATFORM_SESSION)
  if (!bus || !sessions) {
    throw new Error(
      `${DEMO_EXTENSION_ID} requires ${SAIL_PLATFORM_BUS} and ${SAIL_PLATFORM_SESSION}`,
    )
  }

  const messageCount = createMessageCount()
  let attached = false
  let unsubscribe: (() => void) | undefined

  const attach = () => {
    if (attached) {
      return
    }
    if (!sessions.getSession()) {
      return
    }
    attached = true
    unsubscribe = bus.subscribe(async (message, instanceId) => {
      const type =
        message !== null && typeof message === "object" && "type" in message
          ? String((message as { type: unknown }).type)
          : typeof message
      if (type.startsWith("heartbeat")) {
        return
      }

      messageCount.increment()

      const settings =
        (await ctx.storage.get<DemoSettings>(DEMO_SETTINGS_KEY)) ?? DEMO_DEFAULT_SETTINGS
      if (!settings.enabled) {
        return
      }
      console.info(`[${settings.label}] ${type} peer=${instanceId} n=${messageCount.getCount()}`)
    })
  }

  const stopWatch = sessions.onSession(attach)

  ctx.subscriptions.push({
    dispose() {
      stopWatch()
      unsubscribe?.()
      attached = false
    },
  })

  return {
    exports: {
      [SAIL_DEMO_MESSAGE_COUNT]: messageCount,
    },
  }
}

/**
 * Optional. Host calls this after disposing `ctx.subscriptions` (e.g. on unload).
 * Prefer putting listener teardown in subscriptions; use deactivate for anything
 * that is not a disposable registered during activate.
 */
export function deactivate() {
  console.info(`[${DEMO_EXTENSION_ID}] deactivated`)
}
