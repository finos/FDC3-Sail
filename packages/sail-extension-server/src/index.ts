export {
  startExtensionServer,
  type SailExtensionServer,
  type StartExtensionServerOptions,
} from "./single-extension-server.ts"
export {
  discoverExtensions,
  defaultStoredExtensions,
  type DefaultStoredExtensionsOptions,
  type DiscoveredExtension,
} from "./discover.ts"
export {
  ensureExtensionsJson,
  extensionsJsonPath,
  loadActiveExtensionManifestUrlsFromDisk,
  readExtensionsJson,
  writeExtensionsJson,
} from "./extensions-json.ts"
export {
  collectModuleEntries,
  createExtensionsJsonVitePlugin,
  rewriteManifestForDist,
  rewriteModuleExt,
  type CreateExtensionsJsonVitePluginOptions,
} from "./vite-plugin.ts"
