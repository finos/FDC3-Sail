# @finos/sail-finance

Browser deployment of FDC3 Sail — React host for the Desktop Agent, workspace UI, and FDC3 apps in iframes.

## Key Technologies

- **TypeScript** — application code and types
- **React 18+** — UI shell and FDC3 app frames
- **Zustand 5** — client state, including `persist` middleware for workspace and layout state
- **Dockview** (`dockview`, `dockview-react`) — workspace tabs, panels, and pop-out layout
- **Tailwind CSS v4** (+ `tw-animate-css`) — styling
- **Radix UI primitives** — accessible dialogs, menus, popovers, tooltips, and separators
- **shadcn-style utilities** — `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, and `immer`
- **`@finos/sail-browser-agent` / `@finos/sail-env` / `@finos/sail-platform` / `@finos/sail-theme`** — Sail agent, bootstrap helpers, storage, and brand tokens
- **Vite+ (`vp`) / Vitest / Testing Library / Playwright** — build, unit tests, and end-to-end tests

## Documentation

[fdc3-sail.finos.org/docs/packages/sail-finance/overview](https://fdc3-sail.finos.org/docs/packages/sail-finance/overview)

## Development

```bash
npm run dev          # from monorepo root
npm run dev -w @finos/sail-finance
```

Dev server: **http://localhost:3000**

Uses the public FINOS app directory (`https://directory.fdc3.finos.org/v2/apps`). For FDC3 conformance toolbox runs, use `@finos/sail-conformance-harness` instead.
