# Writing a Sail extension

This tutorial rebuilds the in-repo **Message Log** extension
([`extensions/demo`](../../extensions/demo)). Follow along in that folder — every snippet below matches the live sources.

**What it does:** when a user session exists, subscribe to `sail.platform.bus`
and `console.info` each non-heartbeat message — gated by settings stored in
extension storage and edited from a `sail.ui.config` panel. It also publishes
`sail.demo.messageCount` so other extensions can read how many messages were
seen.

## Privileged code

Sail extensions are **not** isolated like FDC3 apps. They load into the Desktop
Agent / host and effectively share its privileges:

- `activate` and UI `mount` run in the host’s JavaScript realm (same process /
  browsing context as the agent shell).
- They receive `getExport` for platform capabilities (`sail.platform.bus`,
  session, catalog, storage, …) and for whatever other trusted extensions
  publish.
- UI contributions render inside host chrome (settings, app bar, hidden roots),
  not in a separate app iframe.

Treat every entry in `extensions.json` like shipping code as part of the agent.
Only enable manifests you trust; an absolute `url` that points at a remote or
dev server still runs with full agent access once activated. There is no
per-extension permission sandbox today.

## 1. Package layout

```
extensions/demo/
├── sail.extension.json
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── api.ts         # published capability id + type
    ├── settings.ts    # ids, storage key, defaults
    ├── activate.ts    # required — exports activate()
    ├── ui.tsx         # config panel contribution
    └── index.ts       # optional public re-exports
```

## 2. Manifest (`sail.extension.json`)

Validate against
[`sail.extension.schema.json`](./sail.extension.schema.json).

```json
{
  "$schema": "../../packages/sail-extension/sail.extension.schema.json",
  "id": "sail.demo",
  "title": "Message Log",
  "version": "0.0.1",
  "description": "Logs each user session's bus traffic when enabled; exports a message-count capability.",
  "license": "Apache-2.0",
  "homepage": "https://github.com/finos/FDC3-Sail",
  "repository": {
    "type": "git",
    "url": "https://github.com/finos/FDC3-Sail.git",
    "directory": "extensions/demo"
  },
  "activation": {
    "module": "./src/activate.ts"
  },
  "extensionDependencies": ["sail.platform.bus", "sail.platform.session"],
  "exports": {
    "sail.demo.messageCount": {
      "description": "Count of non-heartbeat bus messages observed while attached"
    }
  },
  "contributes": {
    "sail.ui.config": [
      {
        "title": "Message Log",
        "module": "./src/ui.tsx"
      }
    ]
  }
}
```

What matters here:

| Field | In the demo |
|---|---|
| `id` | `sail.demo` — stable extension id |
| `activation.module` | ESM that exports `activate` |
| `extensionDependencies` | **Capability** ids (`sail.platform.bus`, `sail.platform.session`), not other extension ids |
| `exports` | Capability ids this extension publishes from `activate()` — here `sail.demo.messageCount` |
| `contributes["sail.ui.config"]` | Settings panel module the host mounts |

Other contribution points hosts may mount: `sail.ui.hidden`, `sail.ui.app.bar`
(constants `SAIL_UI_*` in `@finos/sail-platform`).

### `extensionDependencies` and `exports`

Both fields talk about **capabilities** (string ids in a shared registry), not
extension package names.

| | `extensionDependencies` | `exports` |
|---|---|---|
| Meaning | Capabilities this extension **needs** before `activate` runs | Capabilities this extension **publishes** when `activate` returns |
| Values | Capability ids already available from the platform or another extension | Capability ids this manifest owns; must appear as keys on the object returned from `activate()` |
| Who provides them | Host `platformExports` (`sail.platform.*`) or an earlier extension’s `exports` | This extension’s `activate` return value |

They form a provider → consumer graph:

1. The host pre-registers platform capabilities (`sail.platform.bus`,
   `sail.platform.session`, …) before loading any extension.
2. Each active manifest’s `exports` keys are treated as capabilities that
   extension will provide once activated (ids must be unique across the host).
3. The registry **topo-sorts** extensions: an extension may activate only when
   every id in its `extensionDependencies` is already available.
4. After `activate` succeeds, its returned `exports` are registered, which can
   unblock dependents in the same boot.

So for the demo:

- It **depends** on `sail.platform.bus` and `sail.platform.session` → those must
  already be in `platformExports` (they are not produced by another extension).
- It **exports** `sail.demo.messageCount` → any other extension that lists
  `sail.demo.messageCount` in *its* `extensionDependencies` will activate
  **after** `sail.demo`.

A real consumer graph in-repo:
[`extensions/fdc3`](../../extensions/fdc3) exports `sail.fdc3.channels`;
[`extensions/fdc3-channels`](../../extensions/fdc3-channels) lists that id under
`extensionDependencies`. At boot, `sail.fdc3` always activates first; then
`sail.fdc3.channelSettings` can `getExport("sail.fdc3.channels")` safely.

If a dependency is missing, two providers claim the same export id, or the
graph cycles, load fails before (or while) activating — there is no partial
“best effort” order.

`contributes` does **not** participate in this sort. UI modules are mounted
later by the host when it renders that surface; by then the contributing
extension (and anything it depended on) has already activated.

## 3. `package.json`

Depend on the isomorphic contract and platform capability ids. React is a peer
for the config UI. `@finos/sail-extension-server` is only needed for standalone
authoring (`npm run dev`).

```json
{
  "name": "@finos/sail-extension-demo",
  "version": "0.0.0",
  "type": "module",
  "private": true,
  "description": "Message Log",
  "license": "Apache-2.0",
  "exports": {
    ".": "./src/index.ts",
    "./api": "./src/api.ts",
    "./activate": "./src/activate.ts",
    "./ui": "./src/ui.tsx"
  },
  "scripts": {
    "build": "vp pack",
    "clean": "rimraf dist",
    "dev": "sail-extension-server --port 9100",
    "typecheck": "tsc"
  },
  "dependencies": {
    "@finos/sail-extension": "*",
    "@finos/sail-platform": "*"
  },
  "peerDependencies": {
    "react": ">=18.0.0",
    "react-dom": ">=18.0.0"
  },
  "devDependencies": {
    "@finos/sail-extension-server": "*",
    "@types/react": "^19.1.10",
    "@types/react-dom": "^19.1.x"
  }
}
```

## 4. Shared settings (`src/settings.ts`)

Keep the extension id, storage key, and defaults in one place so `activate` and
the config UI stay in sync. That UI is mounted via the `sail.ui.config`
contribution point — an extension point defined by `@finos/sail-platform`
(`SAIL_UI_CONFIG`).

```ts
/** Matches `sail.extension.json` `id`. */
export const DEMO_EXTENSION_ID = "sail.demo"

export const DEMO_SETTINGS_KEY = "settings"

export type DemoSettings = {
  enabled: boolean
  label: string
}

export const DEMO_DEFAULT_SETTINGS: DemoSettings = {
  enabled: true,
  label: "demo",
}
```

## 5. Published API (`src/api.ts`)

Anything listed under manifest `exports` should have a stable capability id and
a TypeScript type other packages can import. The demo exposes a tiny
message-count service via `@finos/sail-extension-demo/api` (same pattern as
`@finos/sail-extension-fdc3/api`).

```ts
/** Capability id published by `sail.demo` activate (manifest `exports` key). */
export const SAIL_DEMO_MESSAGE_COUNT = "sail.demo.messageCount"

/**
 * Count of non-heartbeat bus messages observed while attached.
 * Independent of whether console logging is enabled.
 */
export type SailDemoMessageCount = {
  getCount(): number
  increment(): number
  reset(): void
}

export function createMessageCount(): SailDemoMessageCount {
  let count = 0
  return {
    getCount: () => count,
    increment: () => {
      count += 1
      return count
    },
    reset: () => {
      count = 0
    },
  }
}
```

## 6. `activate` (`src/activate.ts`)

`activate` receives a host-owned [`SailExtensionContext`](./src/types.ts):

- `ctx.getExport<T>(id)` — resolve platform / earlier-extension capabilities
- `ctx.storage` — durable key/value scoped to this extension
- `ctx.subscriptions` — disposables cleaned up on unload (before optional
  `deactivate`)

The demo waits for a session, then attaches a bus subscriber. Each
non-heartbeat message increments the exported counter; console logging still
reads settings from storage (so the config UI can toggle logging without a
restart). Listeners are disposed via `ctx.subscriptions`.

Keys returned under `exports` **must** match the manifest `exports` map — the
registry registers them for later `getExport` calls.

```ts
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
```

Rules illustrated here:

- Declare needed capabilities in `extensionDependencies`, then resolve with
  typed constants (`SAIL_PLATFORM_BUS`, …).
- Publish your own capabilities via manifest `exports` + `activate` return value.
- Keep durable state in `ctx.storage`, not module globals.
- Push every listener teardown onto `ctx.subscriptions`.
- Keep `activate` isomorphic — no DOM / React / Node-only APIs.

## 7. `deactivate` (same module)

`deactivate` is optional. Export it from the same activation module as
`activate`. On host unload the registry:

1. Disposes every entry in `ctx.subscriptions`
2. Then calls `deactivate` if present

Put listener teardown in subscriptions; use `deactivate` for anything that
should run after that (final logging, flushing, etc.).

```ts
/**
 * Optional. Host calls this after disposing `ctx.subscriptions` (e.g. on unload).
 * Prefer putting listener teardown in subscriptions; use deactivate for anything
 * that is not a disposable registered during activate.
 */
export function deactivate() {
  console.info(`[${DEMO_EXTENSION_ID}] deactivated`)
}
```

## 8. Using an export from another extension

Dependents list the **capability id** in their own
`extensionDependencies` (not the provider’s extension id). The host activates
providers first, then the dependent can `getExport` the service.

Concrete in-repo example:
[`extensions/fdc3-channels`](../../extensions/fdc3-channels) depends on
`sail.fdc3.channels` (published by [`extensions/fdc3`](../../extensions/fdc3)),
imports the typed constant from `@finos/sail-extension-fdc3/api`, and resolves
it in `activate`:

```json
{
  "id": "sail.fdc3.channelSettings",
  "extensionDependencies": ["sail.fdc3.channels"]
}
```

```ts
import type { SailExtensionContext } from "@finos/sail-extension"
import { SAIL_FDC3_CHANNELS, type SailFdc3Channels } from "@finos/sail-extension-fdc3/api"

export async function activate(ctx: SailExtensionContext) {
  const channels = ctx.getExport<SailFdc3Channels>(SAIL_FDC3_CHANNELS)
  if (!channels) {
    throw new Error(`sail.fdc3.channelSettings requires ${SAIL_FDC3_CHANNELS}`)
  }
  return {}
}
```

The same pattern applies to the demo’s counter. Another extension would:

1. Depend on `@finos/sail-extension-demo` (for the typed API).
2. Declare `"extensionDependencies": ["sail.demo.messageCount"]`.
3. Resolve it at activate time:

```ts
import type { SailExtensionContext } from "@finos/sail-extension"
import {
  SAIL_DEMO_MESSAGE_COUNT,
  type SailDemoMessageCount,
} from "@finos/sail-extension-demo/api"

export async function activate(ctx: SailExtensionContext) {
  const counter = ctx.getExport<SailDemoMessageCount>(SAIL_DEMO_MESSAGE_COUNT)
  if (!counter) {
    throw new Error(`requires ${SAIL_DEMO_MESSAGE_COUNT}`)
  }
  console.info("messages so far", counter.getCount())
  return {}
}
```

UI modules can also call `props.getExport(SAIL_DEMO_MESSAGE_COUNT)` when mounted
(after the provider has activated).

## 9. UI contributions

UI is declared in the manifest under `contributes`, keyed by a **contribution
point** id that `@finos/sail-platform` defines. Each contribution points at an
ESM module. The host loads that module, finds a [`SailExtensionUI`](./src/ui.ts),
and calls `mount` — it never imports React components from the extension.

```ts
export type SailExtensionUI = {
  id: string
  title: string
  /** Contribution-point id (e.g. SAIL_UI_CONFIG). */
  type: string
  mount(el: HTMLElement, props: SailExtensionUIProps): () => void
}
```

| Contribution point | Constant | Host mounts it… |
|---|---|---|
| `sail.ui.config` | `SAIL_UI_CONFIG` | In settings / config screens |
| `sail.ui.hidden` | `SAIL_UI_HIDDEN` | In a non-visible root of the top-level page (browser-only edges) |
| `sail.ui.app.bar` | `SAIL_UI_APP_BAR` | In each app panel header |

An extension may contribute to several points (see
[`extensions/fdc3-channels`](../../extensions/fdc3-channels): config + app bar).

### `SailExtensionUIProps`

Every `mount` call receives the same props shape
([`SailExtensionUIProps`](./src/ui.ts)):

```ts
export type SailExtensionUIProps = {
  storage: SailExtensionStorage
  getExport: <T = unknown>(capabilityId: string) => T | undefined
  /** Host-supplied bag for the contribution point. Keys depend on `type`. */
  properties?: Record<string, unknown>
}
```

| Prop | Role |
|---|---|
| `storage` | Same host-owned, per-extension key/value store as `ctx.storage` in `activate`. Persist settings here so activate and UI stay in sync (`storage.get` / `set` / `remove` / `onChange`). |
| `getExport` | Same resolver as `ctx.getExport`. Read platform capabilities or another extension’s published API (e.g. `sail.fdc3.channels`) without importing host internals. |
| `properties` | Optional bag whose **keys depend on the contribution point**. Opaque in `@finos/sail-extension`; `@finos/sail-platform` documents the table. |

`properties` today:

| Contribution point | `properties` keys |
|---|---|
| `sail.ui.config` | _(none)_ |
| `sail.ui.hidden` | _(none)_ |
| `sail.ui.app.bar` | `instanceId: string` (required) — FDC3 app instance for this panel |

For app-bar UIs, prefer `getAppBarProperties(props.properties)` from
`@finos/sail-platform` instead of reading `instanceId` by hand.

### Demo: `sail.ui.config` (`src/ui.tsx`)

The Message Log panel uses `storage` only — no `properties`. `activate` and the
panel share state through the same key / defaults.

```tsx
import { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { SAIL_UI_CONFIG } from "@finos/sail-platform"
import type { SailExtensionUI, SailExtensionUIProps } from "@finos/sail-extension/ui"

import {
  DEMO_DEFAULT_SETTINGS,
  DEMO_EXTENSION_ID,
  DEMO_SETTINGS_KEY,
  type DemoSettings,
} from "./settings"

export function ConfigScreen({ storage }: SailExtensionUIProps) {
  const [enabled, setEnabled] = useState(DEMO_DEFAULT_SETTINGS.enabled)
  const [label, setLabel] = useState(DEMO_DEFAULT_SETTINGS.label)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    void storage.get<DemoSettings>(DEMO_SETTINGS_KEY).then(stored => {
      setEnabled(stored?.enabled ?? DEMO_DEFAULT_SETTINGS.enabled)
      setLabel(stored?.label ?? DEMO_DEFAULT_SETTINGS.label)
      setReady(true)
    })
  }, [storage])

  async function persist(next: DemoSettings): Promise<void> {
    await storage.set(DEMO_SETTINGS_KEY, next)
  }

  if (!ready) {
    return <p>Loading…</p>
  }

  return (
    <form
      style={{ display: "flex", flexDirection: "column", gap: "0.75rem", maxWidth: "24rem" }}
      onSubmit={event => event.preventDefault()}
    >
      <p style={{ margin: 0 }}>
        When enabled, messages on <code>sail.platform.bus</code> are written to the console.
      </p>
      <label style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
        <input
          type="checkbox"
          checked={enabled}
          onChange={event => {
            const next = { enabled: event.target.checked, label }
            setEnabled(next.enabled)
            void persist(next)
          }}
        />
        Log bus messages
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
        Log label
        <input
          type="text"
          value={label}
          onChange={event => {
            const next = { enabled, label: event.target.value }
            setLabel(next.label)
            void persist(next)
          }}
        />
      </label>
    </form>
  )
}

export function mount(el: HTMLElement, props: SailExtensionUIProps): () => void {
  const root = createRoot(el)
  root.render(<ConfigScreen {...props} />)
  return () => {
    root.unmount()
  }
}

export const demoExtensionUI: SailExtensionUI = {
  id: DEMO_EXTENSION_ID,
  title: "Message Log",
  type: SAIL_UI_CONFIG,
  mount,
}

export default demoExtensionUI
```

### Channels example: `getExport` + `properties`

[`extensions/fdc3-channels`](../../extensions/fdc3-channels) shows both other
props in practice:

- **Config** (`src/ui.tsx`, `SAIL_UI_CONFIG`) — uses `getExport(SAIL_FDC3_CHANNELS)`
  to edit the user-channel catalog (no local `storage` for the catalog; the
  capability owns persistence).
- **App bar** (`src/ui-app-bar.tsx`, `SAIL_UI_APP_BAR`) — uses `getExport` for the
  same API **and** `properties.instanceId` so the selector is scoped to the
  panel’s app instance:

```tsx
import { getAppBarProperties, SAIL_UI_APP_BAR } from "@finos/sail-platform"
import type { SailExtensionUI, SailExtensionUIProps } from "@finos/sail-extension/ui"
import {
  SAIL_FDC3_CHANNELS,
  type SailFdc3Channels,
} from "@finos/sail-extension-fdc3/api"

export function ChannelSelectorAppBar({ getExport, properties }: SailExtensionUIProps) {
  const appBar = getAppBarProperties(properties)
  const channelsApi = getExport<SailFdc3Channels>(SAIL_FDC3_CHANNELS)
  const instanceId = appBar?.instanceId

  if (!instanceId || !channelsApi) {
    return null
  }

  // …render selector; call channelsApi.changeAppChannel(instanceId, channelId)
}

export function mount(el: HTMLElement, props: SailExtensionUIProps): () => void {
  const root = createRoot(el)
  root.render(<ChannelSelectorAppBar {...props} />)
  return () => root.unmount()
}

export const channelSelectorAppBarUi: SailExtensionUI = {
  id: FDC3_CHANNELS_EXTENSION_ID,
  title: "Channel selector",
  type: SAIL_UI_APP_BAR,
  mount,
}
```

Hosts pass `{ instanceId }` when mounting app-bar slots; without it the
contribution cannot know which app it belongs to.

## 10. Register with a host

Enabling an extension grants it Desktop Agent privileges (see
[Privileged code](#privileged-code) above). Prefer path-absolute URLs under your
own `/extensions` tree; only use absolute remote/dev URLs when you intentionally
trust that origin.

Hosts keep a root `extensions.json` (gitignored; seeded by
`@finos/sail-extension-server`). Each entry is a
[`StoredExtension`](./src/stored-extension.ts):

```json
{
  "url": "/extensions/demo/sail.extension.json",
  "active": true
}
```

- **`active`** — when `false`, the host skips this manifest at boot. Flip it on
  disk; the change applies on the **next host boot** (not via `sail.ui.config`).
- **`url`** — location of that extension’s `sail.extension.json`. Use a
  **path-absolute** or **absolute** URL (see below). Document-relative paths
  like `extensions/demo/…` are not resolved for you.

### Path-absolute vs absolute `url`

`loadActiveExtensionManifestUrls` / `resolveExtensionUrl` treat `url` as:

| Form | Example | Resolution |
|---|---|---|
| Path-absolute | `/extensions/demo/sail.extension.json` | Joined with the host origin (`https://app.example` → `https://app.example/extensions/demo/sail.extension.json`). Same-origin as the running host. |
| Absolute | `http://127.0.0.1:9100/sail.extension.json` | Used as-is (any scheme with `:`). Cross-origin / other ports OK when CORS and module loading allow it. |

In this monorepo the host Vite plugin serves the `extensions/` tree at
`/extensions/<dir>/…`, so seeded entries use path-absolute URLs:

```json
[
  { "url": "/extensions/demo/sail.extension.json", "active": true },
  { "url": "/extensions/fdc3/sail.extension.json", "active": true }
]
```

(see [`@finos/sail-extension-server`](../sail-extension-server/README.md)).

For standalone authoring (out-of-tree or one package on its own port), serve the
extension and point `url` at that absolute origin:

```bash
cd extensions/demo && npm run dev
# → sail-extension-server --port 9100
```

```json
{
  "url": "http://127.0.0.1:9100/sail.extension.json",
  "active": true
}
```

Path-absolute is the default for bundled / monorepo extensions; absolute URLs
are how you load an extension from another host or the single-extension
dev server without copying it under `/extensions`.

## 11. What the host does at boot

1. Pre-register platform capabilities only (`sail.platform.*`).
2. Fetch each active `sail.extension.json` (including `sail.demo`).
3. Fail on duplicate capability export ids.
4. Topo-sort by `extensionDependencies`; activate providers first
   (`sail.demo` before anything that depends on `sail.demo.messageCount`).
5. `import(activation.module)` → `activate(ctx)` → register returned exports.
6. Mount `contributes` when the host renders that UI surface (e.g. settings →
   Message Log).

On unload: dispose `ctx.subscriptions`, then call optional `deactivate`.

## 12. Try it

1. Ensure `extensions.json` has the demo URL with `"active": true`.
2. Boot a Sail host (e.g. sail-finance).
3. Open the Message Log settings panel; leave logging enabled.
4. Create / use a session so bus traffic flows.
5. Watch the browser console for lines like `[demo] … peer=… n=…`.
6. Disable logging or change the label — the next message reflects storage;
   the exported counter still increments while logging is off.

## Checklist (for your own extension)

- [ ] Unique `id`; schema-valid `sail.extension.json`
- [ ] `activation.module` exports `activate` (and optional `deactivate`)
- [ ] `extensionDependencies` lists every capability you `getExport`
- [ ] Any published APIs appear in both manifest `exports` and `activate`’s return
- [ ] Disposables pushed to `ctx.subscriptions`
- [ ] Durable state via `ctx.storage`
- [ ] UI modules export `SailExtensionUI` / `mount`
- [ ] Host `extensions.json` entry with `"active": true` and a **trusted** `url`

## Further examples

| Extension | Adds beyond the demo |
|---|---|
| [`extensions/fdc3`](../../extensions/fdc3) | Several capability `exports`; `sail.ui.hidden` + `sail.ui.app.bar` |
| [`extensions/fdc3-channels`](../../extensions/fdc3-channels) | Consumer of `sail.fdc3.channels` (see §8); config + app bar |

Contract reference: [README.md](./README.md).
