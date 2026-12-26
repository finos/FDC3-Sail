import type { Panel, Tab, Workspace } from "./workspace-store"

/**
 * Plain-JSON panel entry inside a {@link WorkspaceProfile}.
 */
export interface WorkspaceProfilePanel {
  panelId?: string
  appId: string
  title: string
  url: string
  icon?: string | null
}

/**
 * Plain-JSON tab entry inside a {@link WorkspaceProfile}.
 */
export interface WorkspaceProfileTab {
  tabId?: string
  name: string
  panels: WorkspaceProfilePanel[]
}

/**
 * Plain-JSON workspace entry inside a {@link WorkspaceProfile}.
 */
export interface WorkspaceProfileEntry {
  uuid?: string
  name: string
  timeLastSaved?: number
  tabs: WorkspaceProfileTab[]
  activeTabId?: string
  dockviewLayout?: unknown
}

/**
 * Portable JSON format for seeding, importing, or exporting Sail Finance workspaces.
 */
export interface WorkspaceProfile {
  workspaces: WorkspaceProfileEntry[]
  activeWorkspaceId?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function assertNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Invalid workspace profile: "${field}" must be a non-empty string`)
  }
  return value
}

function assertOptionalString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Invalid workspace profile: "${field}" must be a non-empty string when set`)
  }
  return value
}

function assertSafeHttpUrl(value: string, field: string): string {
  let parsed: URL
  try {
    parsed = new URL(value, "http://localhost")
  } catch {
    throw new Error(`Invalid workspace profile: "${field}" must be a valid http(s) or relative URL`)
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Invalid workspace profile: "${field}" must use http:, https:, or a relative URL`,
    )
  }
  return value
}

function parsePanel(raw: unknown, index: number): WorkspaceProfilePanel {
  if (!isRecord(raw)) {
    throw new Error(`Invalid workspace profile: panel[${index}] must be an object`)
  }
  const panelId = assertOptionalString(raw.panelId, `panel[${index}].panelId`)
  const appId = assertNonEmptyString(raw.appId, `panel[${index}].appId`)
  const title = assertNonEmptyString(raw.title, `panel[${index}].title`)
  const url = assertSafeHttpUrl(
    assertNonEmptyString(raw.url, `panel[${index}].url`),
    `panel[${index}].url`,
  )

  let icon: string | null | undefined
  if (raw.icon === undefined || raw.icon === null) {
    icon = raw.icon
  } else if (typeof raw.icon === "string") {
    icon = raw.icon.trim().length > 0 ? assertSafeHttpUrl(raw.icon, `panel[${index}].icon`) : null
  } else {
    throw new Error(`Invalid workspace profile: "panel[${index}].icon" must be a string or null`)
  }

  return {
    ...(panelId !== undefined ? { panelId } : {}),
    appId,
    title,
    url,
    ...(icon !== undefined ? { icon } : {}),
  }
}

function parseTab(raw: unknown, index: number): WorkspaceProfileTab {
  if (!isRecord(raw)) {
    throw new Error(`Invalid workspace profile: tab[${index}] must be an object`)
  }
  const tabId = assertOptionalString(raw.tabId, `tab[${index}].tabId`)
  const name = assertNonEmptyString(raw.name, `tab[${index}].name`)
  if (!Array.isArray(raw.panels)) {
    throw new Error(`Invalid workspace profile: "tab[${index}].panels" must be an array`)
  }

  return {
    ...(tabId !== undefined ? { tabId } : {}),
    name,
    panels: raw.panels.map((panel, panelIndex) => parsePanel(panel, panelIndex)),
  }
}

function parseWorkspaceEntry(raw: unknown, index: number): WorkspaceProfileEntry {
  if (!isRecord(raw)) {
    throw new Error(`Invalid workspace profile: workspaces[${index}] must be an object`)
  }
  const uuid = assertOptionalString(raw.uuid, `workspaces[${index}].uuid`)
  const name = assertNonEmptyString(raw.name, `workspaces[${index}].name`)
  const activeTabId = assertOptionalString(raw.activeTabId, `workspaces[${index}].activeTabId`)

  if (
    raw.timeLastSaved !== undefined &&
    (typeof raw.timeLastSaved !== "number" || !Number.isFinite(raw.timeLastSaved))
  ) {
    throw new Error(
      `Invalid workspace profile: "workspaces[${index}].timeLastSaved" must be a finite number`,
    )
  }

  if (!Array.isArray(raw.tabs)) {
    throw new Error(`Invalid workspace profile: "workspaces[${index}].tabs" must be an array`)
  }

  return {
    ...(uuid !== undefined ? { uuid } : {}),
    name,
    ...(raw.timeLastSaved !== undefined ? { timeLastSaved: raw.timeLastSaved } : {}),
    tabs: raw.tabs.map((tab, tabIndex) => parseTab(tab, tabIndex)),
    ...(activeTabId !== undefined ? { activeTabId } : {}),
    ...(raw.dockviewLayout !== undefined ? { dockviewLayout: raw.dockviewLayout } : {}),
  }
}

/**
 * Validate an unknown JSON payload as a {@link WorkspaceProfile}.
 */
export function parseWorkspaceProfile(input: unknown): WorkspaceProfile {
  if (!isRecord(input)) {
    throw new Error("Invalid workspace profile: root value must be an object")
  }
  if (!Array.isArray(input.workspaces) || input.workspaces.length === 0) {
    throw new Error('Invalid workspace profile: "workspaces" must be a non-empty array')
  }
  const activeWorkspaceId = assertOptionalString(input.activeWorkspaceId, "activeWorkspaceId")

  return {
    workspaces: input.workspaces.map((entry, index) => parseWorkspaceEntry(entry, index)),
    ...(activeWorkspaceId !== undefined ? { activeWorkspaceId } : {}),
  }
}

/**
 * Convert a validated {@link WorkspaceProfile} into the Map-backed state used by `workspace-store`.
 */
export function workspaceProfileToState(
  profile: WorkspaceProfile,
  options?: { createId?: () => string; now?: () => number },
): { workspaces: Map<string, Workspace>; activeWorkspaceId: string } {
  const createId = options?.createId ?? ((): string => crypto.randomUUID())
  const now = options?.now ?? ((): number => Date.now())

  const workspaces = new Map<string, Workspace>()
  let firstWorkspaceId = ""

  for (const entry of profile.workspaces) {
    const uuid = entry.uuid ?? createId()
    if (!firstWorkspaceId) {
      firstWorkspaceId = uuid
    }

    const tabs = new Map<string, Tab>()
    let firstTabId = ""

    const sourceTabs =
      entry.tabs.length > 0 ? entry.tabs : [{ name: "Main", panels: [] as WorkspaceProfilePanel[] }]

    for (const rawTab of sourceTabs) {
      const tabId = rawTab.tabId ?? createId()
      if (!firstTabId) {
        firstTabId = tabId
      }

      const panels = new Map<string, Panel>()
      for (const rawPanel of rawTab.panels) {
        const panelId = rawPanel.panelId ?? createId()
        panels.set(panelId, {
          panelId,
          appId: rawPanel.appId,
          title: rawPanel.title,
          url: rawPanel.url,
          icon: rawPanel.icon ?? null,
        })
      }

      tabs.set(tabId, {
        tabId,
        name: rawTab.name,
        panels,
      })
    }

    const activeTabId =
      entry.activeTabId && tabs.has(entry.activeTabId) ? entry.activeTabId : firstTabId

    workspaces.set(uuid, {
      uuid,
      name: entry.name,
      timeLastSaved: entry.timeLastSaved ?? now(),
      layout: {
        tabs,
        activeTabId,
        dockviewLayout: entry.dockviewLayout ?? null,
      },
    })
  }

  const activeWorkspaceId =
    profile.activeWorkspaceId && workspaces.has(profile.activeWorkspaceId)
      ? profile.activeWorkspaceId
      : firstWorkspaceId

  return { workspaces, activeWorkspaceId }
}

/**
 * Export the current Map-backed workspace store state into a portable {@link WorkspaceProfile}.
 */
export function exportWorkspaceProfile(state: {
  workspaces: Map<string, Workspace>
  activeWorkspaceId: string
}): WorkspaceProfile {
  const workspaces: WorkspaceProfileEntry[] = Array.from(state.workspaces.values()).map(
    workspace => ({
      uuid: workspace.uuid,
      name: workspace.name,
      timeLastSaved: workspace.timeLastSaved,
      tabs: Array.from(workspace.layout.tabs.values()).map(tab => ({
        tabId: tab.tabId,
        name: tab.name,
        panels: Array.from(tab.panels.values()).map(panel => ({
          panelId: panel.panelId,
          appId: panel.appId,
          title: panel.title,
          url: panel.url,
          icon: panel.icon,
        })),
      })),
      activeTabId: workspace.layout.activeTabId,
      dockviewLayout: workspace.layout.dockviewLayout,
    }),
  )

  return {
    workspaces,
    ...(state.activeWorkspaceId ? { activeWorkspaceId: state.activeWorkspaceId } : {}),
  }
}

/**
 * Fetch and validate a workspace profile JSON document from a URL.
 */
export async function fetchWorkspaceProfile(
  url: string,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceProfile> {
  assertSafeHttpUrl(url, "workspaceProfileUrl")
  const response = await fetcher(url)
  if (!response.ok) {
    throw new Error(
      `Failed to fetch workspace profile from "${url}": ${response.status} ${response.statusText}`,
    )
  }
  const data: unknown = await response.json()
  return parseWorkspaceProfile(data)
}

/**
 * Seed a workspace store from a profile URL when no persisted workspaces exist yet.
 * Never throws: fetch or parse failures are logged and skipped so startup continues.
 */
export async function seedDefaultWorkspaceProfile(options: {
  url: string | undefined
  hasPersisted: () => boolean
  importProfile: (profile: WorkspaceProfile) => void
  fetcher?: typeof fetch
}): Promise<boolean> {
  if (!options.url || options.hasPersisted()) {
    return false
  }
  try {
    const profile = await fetchWorkspaceProfile(options.url, options.fetcher)
    options.importProfile(profile)
    console.log("[Sail] Seeded default workspace profile from %s", options.url)
    return true
  } catch (err: unknown) {
    console.warn("[Sail] Failed to load default workspace profile from %s:", options.url, err)
    return false
  }
}
