import type { SailDesktopAgent } from "@finos/sail-browser-agent"

import type { WorkspaceStore } from "./workspace-store"

/**
 * Persists each panel's FDC3 user channel in the workspace store and restores
 * it when the panel's app reconnects after a reload or workspace switch.
 */
export function persistPanelChannels(
  agent: Pick<SailDesktopAgent, "apps" | "channels">,
  getStore: () => Pick<WorkspaceStore, "setPanelChannel" | "getPanelChannel">,
): () => void {
  const panelIdByInstanceId = new Map<string, string>()
  let disposed = false

  const unsubConnect = agent.apps.onConnect(metadata => {
    const panelId = metadata.hostIdentifier ?? metadata.instanceId
    panelIdByInstanceId.set(metadata.instanceId, panelId)

    const savedChannel = getStore().getPanelChannel(panelId)
    if (!savedChannel) {
      return
    }
    if (agent.channels.getAppChannel(metadata.instanceId)?.id === savedChannel) {
      return
    }

    queueMicrotask(() => {
      if (disposed || !panelIdByInstanceId.has(metadata.instanceId)) {
        return
      }
      if (agent.channels.getAppChannel(metadata.instanceId)?.id === savedChannel) {
        return
      }
      void agent.channels
        .changeAppChannel(metadata.instanceId, savedChannel)
        .catch((err: unknown) => {
          console.warn(
            `[Sail] Failed to restore channel "${savedChannel}" for panel ${panelId}:`,
            err,
          )
        })
    })
  })

  const unsubDisconnect = agent.apps.onDisconnect(instanceId => {
    panelIdByInstanceId.delete(instanceId)
  })

  const unsubChannelChange = agent.channels.onAppChannelChange(({ instanceId, channelId }) => {
    const panelId = panelIdByInstanceId.get(instanceId) ?? instanceId
    getStore().setPanelChannel(panelId, channelId)
  })

  return () => {
    disposed = true
    panelIdByInstanceId.clear()
    unsubConnect()
    unsubDisconnect()
    unsubChannelChange()
  }
}
