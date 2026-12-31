import { MessagePortTransport } from "../message-port"
import { bridgeAppPort } from "./wcp-message-routing"
import type { WCPRoutingContext } from "./wcp-message-routing"
import type {
  AppConnectionMetadata,
  WCP1HelloMessage,
  WCP3HandshakeMessage,
  AppConnectionOptions,
} from "./wcp-types"
import { resolveHostIdentifierFromSource } from "./wcp-host-identifier"
import type { LogPayloadDetail } from "../../logging/logger"
import { negotiateFdc3Version } from "../../agent/fdc3-version"

export interface WCPHandshakeContext extends WCPRoutingContext {
  options: Required<AppConnectionOptions>
  /** Host-configured payload detail for MessagePortTransport logs. */
  logPayloadDetail: LogPayloadDetail
  /**
   * Desktop Agent maximum supported FDC3 version (from implementationMetadata).
   * Per-connection wire version is negotiated from WCP1Hello against this cap.
   */
  maxFdc3Version: string
  /** Pending WCP4 validation timeout handles keyed by temp instanceId. */
  handshakeTimeouts?: Map<string, ReturnType<typeof setTimeout>>
}

/**
 * Handle WCP1Hello message from an app
 *
 * Steps:
 * 1. Create MessageChannel
 * 2. Wrap port2 as MessagePortTransport
 * 3. Bridge app port messages into BrowserAppConnection routing
 * 4. Negotiate FDC3 wire version from Hello payload
 * 5. Send WCP3Handshake with port1 to app
 * 6. Store connection metadata
 */
export function handleWCP1Hello(
  event: MessageEvent<WCP1HelloMessage>,
  context: WCPHandshakeContext,
): void {
  // Validate event source exists (required for postMessage)
  if (!event.source) {
    context.logger.warn("WCP1Hello received from null source, ignoring")
    return
  }

  const { data: message } = event
  const { connectionAttemptUuid } = message.meta

  // Create MessageChannel for this app connection
  const channel = new MessageChannel()

  // Generate temporary instanceId until WCP4 validation completes.
  // After validation, updateConnectionMetadata() migrates to actual instanceId
  // from AppInstanceRegistry. This allows routing messages during handshake
  // before the Desktop Agent has validated the app identity.
  const instanceId = `temp-${connectionAttemptUuid}`

  // Wrap port2 as the app-side MessagePort adapter (host logger + payload detail).
  const appTransport = new MessagePortTransport(channel.port2, {
    logger: context.options.logger,
    logPayloadDetail: context.logPayloadDetail,
  })

  // Bridge app port messages into BrowserAppConnection routing.
  bridgeAppPort(appTransport, context)

  // Extract host identifier from iframe's name attribute (AppLauncher.instanceId).
  // WCP4 carries this as claimed instanceId; the agent only adopts it on reconnect reuse.
  // Note: For cross-origin iframes, accessing window.name will throw SecurityError
  // so we wrap it in try-catch and gracefully fall back to undefined
  const sourceWindow = event.source as Window
  const hostIdentifier = resolveHostIdentifierFromSource(sourceWindow, context.options)

  const fdc3Version = negotiateFdc3Version(message.payload.fdc3Version, context.maxFdc3Version)
  if (!fdc3Version) {
    context.logger.warn("WCP1Hello rejected: unsupported or missing fdc3Version", {
      requested: message.payload.fdc3Version,
      maxSupported: context.maxFdc3Version,
    })
    channel.port1.close()
    channel.port2.close()
    return
  }

  // Store connection metadata
  const metadata: AppConnectionMetadata = {
    instanceId,
    appId: "unknown", // Will be set after WCP4 validation
    connectionAttemptUuid,
    messageOrigin: event.origin,
    source: sourceWindow,
    port: channel.port2,
    connectedAt: new Date(),
    hostIdentifier,
    fdc3Version,
  }
  context.connectionRegistry.connections.set(instanceId, metadata)
  context.connectionRegistry.messagePortTransports.set(instanceId, appTransport)
  context.connectionRegistry.transportToInstanceId.set(appTransport, instanceId)

  context.emit("fdc3VersionNegotiated", {
    tempInstanceId: instanceId,
    hostIdentifier,
    fdc3Version,
  })

  // Create WCP3Handshake response
  const handshake: WCP3HandshakeMessage = {
    type: "WCP3Handshake",
    meta: {
      connectionAttemptUuid,
      timestamp: new Date().toISOString(),
    },
    payload: {
      fdc3Version,
      intentResolverUrl: context.options.getIntentResolverUrl(instanceId) ?? false,
      channelSelectorUrl: context.options.getChannelSelectorUrl(instanceId) ?? false,
    },
  } as unknown as WCP3HandshakeMessage

  // Send WCP3Handshake to app with port1
  // event.source is validated above, safe to cast
  try {
    ;(event.source as Window).postMessage(handshake, event.origin, [channel.port1])
  } catch (error) {
    // Roll back registry state before disconnecting so onDisconnect does not
    // treat a failed WCP3 postMessage as a live-instance teardown.
    context.connectionRegistry.connections.delete(instanceId)
    context.connectionRegistry.messagePortTransports.delete(instanceId)
    context.connectionRegistry.transportToInstanceId.delete(appTransport)
    appTransport.disconnect()
    channel.port1.close()
    throw error
  }

  // Set timeout to clean up stale connections that don't complete WCP4 validation
  // If appId is still "unknown" after timeout, the handshake failed
  const timeoutId = setTimeout(() => {
    context.handshakeTimeouts?.delete(instanceId)
    const connection = context.connectionRegistry.connections.get(instanceId)
    if (connection && connection.appId === "unknown") {
      context.logger.warn(
        `[BrowserAppConnection] Connection ${instanceId} timed out waiting for WCP4 validation, cleaning up`,
      )
      context.disconnectApp(instanceId)
      context.emit("handshakeFailed", new Error("WCP4 validation timeout"), connectionAttemptUuid)
    }
  }, context.options.handshakeTimeout)
  context.handshakeTimeouts?.set(instanceId, timeoutId)

  // Note: appConnected event will be fired after WCP4 validation by Desktop Agent
}
