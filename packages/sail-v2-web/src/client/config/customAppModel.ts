import type { DirectoryApp, WebAppDetails } from "@finos/sail-headless-agent"
import { v4 as uuid } from "uuid"
import { validateApp as runValidateApp, type AppValidationErrors } from "./validation"

export type EditableIntent = {
  name: string
  contexts: string[]
}

export type AppType = "web" | "native"

export type AppIcon = {
  src: string
  size?: string
  type?: string
}

export type AppScreenshot = {
  src: string
  label?: string
  size?: string
  type?: string
}

export type EnhancedEditableState = {
  rowId: string
  id: string
  title: string
  type: AppType
  url: string
  path?: string
  arguments?: string
  description: string
  publisher: string
  version: string
  categories: string[]
  icons: AppIcon[]
  screenshots: AppScreenshot[]
  intents: EditableIntent[]
  errors: AppValidationErrors
}

export const DEFAULT_APP_ICON = "/icons/control/choose-app.svg"
export const DEFAULT_APP_SCREENSHOT = "/images/screenshot.webp"

export function newEnhancedApp(): EnhancedEditableState {
  return {
    rowId: uuid(),
    id: "app-" + uuid().substring(0, 8),
    title: "",
    type: "web",
    url: "",
    description: "",
    publisher: "",
    version: "1.0.0",
    categories: [],
    icons: [{ src: DEFAULT_APP_ICON }],
    screenshots: [{ src: DEFAULT_APP_SCREENSHOT, label: "Default Screenshot" }],
    intents: [],
    errors: {},
  }
}

export function validateEditableApp(app: EnhancedEditableState): EnhancedEditableState {
  return {
    ...app,
    errors: runValidateApp({
      id: app.id,
      title: app.title,
      type: app.type,
      url: app.url,
      publisher: app.publisher,
      version: app.version,
    }),
  }
}

export function checkDuplicateId(id: string, currentApps: EnhancedEditableState[]): boolean {
  const normalized = id.trim()
  if (!normalized) {
    return false
  }
  return currentApps.filter(app => app.id.trim() === normalized).length > 1
}

export function collectKnownIntentNames(
  knownApps: DirectoryApp[],
  staticIntents: string[],
): string[] {
  const allIntents = [...staticIntents]
  knownApps.forEach(a => {
    if (a.interop?.intents?.listensFor) {
      allIntents.push(...Object.keys(a.interop.intents.listensFor))
    }
    if (a.interop?.intents?.raises) {
      allIntents.push(...Object.keys(a.interop.intents.raises))
    }
  })
  return [...new Set(allIntents)].sort()
}

export function collectKnownContextTypes(
  knownApps: DirectoryApp[],
  staticContexts: string[],
): string[] {
  const allContexts = [...staticContexts]
  knownApps.forEach(a => {
    if (a.interop?.userChannels) {
      allContexts.push(...(a.interop.userChannels.listensFor ?? []))
      allContexts.push(...(a.interop.userChannels.broadcasts ?? []))
    }
    if (a.interop?.appChannels) {
      a.interop.appChannels.forEach(ac => {
        allContexts.push(...(ac.broadcasts ?? []))
        allContexts.push(...(ac.listensFor ?? []))
      })
    }
    if (a.interop?.intents?.listensFor) {
      Object.values(a.interop.intents.listensFor).forEach(v => {
        allContexts.push(...v.contexts)
      })
    }
    if (a.interop?.intents?.raises) {
      Object.values(a.interop.intents.raises).forEach(v => {
        allContexts.push(...v)
      })
    }
  })
  return [...new Set(allContexts)].sort()
}

export function convertEnhancedToDirectoryApp(app: EnhancedEditableState): DirectoryApp {
  const details: DirectoryApp["details"] =
    app.type === "web"
      ? { url: app.url }
      : {
          path: app.path ?? "",
          ...(app.arguments ? { arguments: app.arguments } : {}),
        }

  return {
    appId: app.id,
    title: app.title,
    name: app.title,
    details,
    type: app.type,
    description: app.description,
    publisher: app.publisher,
    version: app.version,
    categories: app.categories,
    icons: app.icons,
    screenshots: app.screenshots,
    interop: {
      intents: {
        listensFor: Object.fromEntries(
          app.intents.map(i => [
            i.name,
            {
              displayName: i.name,
              contexts: i.contexts,
            },
          ]),
        ),
      },
    },
  }
}

export function convertEnhancedToDirectoryApps(apps: EnhancedEditableState[]): DirectoryApp[] {
  return apps.map(convertEnhancedToDirectoryApp)
}

export function convertFromDirectoryApp(a: DirectoryApp): EnhancedEditableState {
  const lf = a.interop?.intents?.listensFor ?? {}
  const nativeDetails = a.details as { path?: string; arguments?: string } | undefined

  return validateEditableApp({
    rowId: uuid(),
    id: a.appId,
    type: a.type === "native" ? "native" : "web",
    url: (a.details as WebAppDetails | undefined)?.url ?? "",
    path: nativeDetails?.path,
    arguments: nativeDetails?.arguments,
    title: a.title,
    description: a.description ?? "",
    publisher: a.publisher ?? "FINOS",
    version: a.version ?? "1.0.0",
    categories: a.categories ?? [],
    icons: a.icons?.length ? a.icons : [{ src: DEFAULT_APP_ICON }],
    screenshots: a.screenshots?.length
      ? a.screenshots
      : [{ src: DEFAULT_APP_SCREENSHOT, label: "Default Screenshot" }],
    intents: Object.keys(lf).map(k => {
      const val = lf[k] ?? { contexts: [] }
      return {
        name: k,
        contexts: val.contexts,
      }
    }),
    errors: {},
  })
}

export function convertFromDirectoryApps(apps: DirectoryApp[]): EnhancedEditableState[] {
  return apps.map(convertFromDirectoryApp)
}
