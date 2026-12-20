# @finos/sail-browser-agent

Browser-first [FDC3 2.2](https://fdc3.finos.org/docs/api/spec) Desktop Agent — DACP handlers, channels, intents, app directory, and WCP app connection. One Desktop Agent per host page; FDC3 web apps connect via WCP and `MessagePort`.

The agent owns its app-connection edge. You implement `AppLauncher` and wire host UI — there is no transport to configure.

Platform concerns (layout, workspace, storage, Sail config) belong in [`@finos/sail-platform`](../sail-platform/README.md), not in this package.

## Documentation

Full documentation lives on the **FDC3 Sail docs site** (single source of truth):

| Topic | Link |
|-------|------|
| Overview & quick start | [fdc3-sail.finos.org/docs/packages/browser-agent/overview](https://fdc3-sail.finos.org/docs/packages/browser-agent/overview) |
| **Integrator guide** (start here) | [fdc3-sail.finos.org/docs/packages/browser-agent/integrator-guide](https://fdc3-sail.finos.org/docs/packages/browser-agent/integrator-guide) |
| Composition & diagrams | [fdc3-sail.finos.org/docs/packages/browser-agent/composition](https://fdc3-sail.finos.org/docs/packages/browser-agent/composition) |
| Engine BDD inventory | [fdc3-sail.finos.org/docs/packages/headless-agent/bdd](https://fdc3-sail.finos.org/docs/packages/headless-agent/bdd) |
| Conformance harness | [fdc3-sail.finos.org/docs/packages/conformance-harness/overview](https://fdc3-sail.finos.org/docs/packages/conformance-harness/overview) |

## Install

```bash
npm install @finos/sail-browser-agent
```

## Minimal example

```typescript
import { SailDesktopAgent } from "@finos/sail-browser-agent"
import type { AppLauncher } from "@finos/sail-browser-agent"

const desktopAgent = new SailDesktopAgent({
  appDirectories: ["/apps.json"],
  appLauncher: myAppLauncher,
})
desktopAgent.start()
// iframe apps can await fdc3.getAgent()
```

Inbound messages are validated against the FDC3 schema. The default `validation: "warn"`
logs failures and dispatches anyway; use `"strict"` to reject malformed messages, or
`"off"` to skip the check.

See the [integrator guide](https://fdc3-sail.finos.org/docs/packages/browser-agent/integrator-guide) for host contracts, intent resolution, channel chrome, and browser-first adoption.

## Key Technologies

- **TypeScript** — implementation and public types
- **FDC3 APIs** (`@finos/fdc3`, `@finos/fdc3-schema`) — app-facing API types and inbound message schema validation
- **Web Connection Protocol (WCP) and `MessagePort`** — browser transport between the Desktop Agent and FDC3 apps
- **`@finos/sail-headless-agent`** — shared DACP engine and 2.2 / 3.0 message handlers
- **Vite+ (`vp`) / Vitest** — build and unit testing (jsdom, `expect`, `lodash`, `tsx`)

## License

Copyright 2025 FINOS. Distributed under the Apache 2.0 License.
