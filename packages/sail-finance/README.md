# @finos/sail-finance

Browser deployment of FDC3 Sail — React host for the Desktop Agent, workspace UI, and FDC3 apps in iframes.

## Documentation

[fdc3-sail.finos.org/docs/packages/sail-finance/overview](https://fdc3-sail.finos.org/docs/packages/sail-finance/overview)

## Development

```bash
npm run dev          # from monorepo root
npm run dev -w @finos/sail-finance
```

Dev server: **http://localhost:3000**

Uses the public FINOS app directory (`https://directory.fdc3.finos.org/v2/apps`). For FDC3 conformance toolbox runs, use `@finos/sail-conformance-harness` instead.

## Key technologies

- **TypeScript**
- **React 19** — UI framework
- **Zustand** with **Immer** — state management
- **Dockview** — workspace layout (tabbed, dockable panels)
- **Tailwind CSS v4** with **shadcn/ui** components (Radix UI primitives, `class-variance-authority`, `tailwind-merge`)
- **lucide-react** — icons
- **[`@finos/sail-browser-agent`](../sail-browser-agent/README.md)**, **[`@finos/sail-platform`](../sail-platform/README.md)**, **[`@finos/sail-env`](../sail-env/README.md)**, **[`@finos/sail-theme`](../sail-theme/README.md)**
- **Vite+** — dev server, build, lint and format
- **Vitest** with **Testing Library** — unit and component tests
- **Playwright** — end-to-end tests
