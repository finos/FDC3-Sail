# Website

Documentation site for FDC3 Sail, built with [Docusaurus](https://docusaurus.io/).

**Production:** [https://fdc3-sail.finos.org](https://fdc3-sail.finos.org) (Netlify)

## Local development

From the monorepo root (preferred):

```bash
npm run docs:dev
```

Or from this directory:

```bash
npm install   # from repo root once
npm start
```

Opens at **http://localhost:3000/** (`baseUrl` is `/`).

## Build

```bash
npm run docs:build   # from repo root
# or: npm run build  # from this directory (runs inventory + shell prebuild)
```

Static output is in `build/`.

### Host-shell endpoints

`prebuild` / `prestart` run [`scripts/prepare-shells.mjs`](./scripts/prepare-shells.mjs), which builds
`@finos/sail-finance` and `@finos/sail-one` with subdirectory bases and copies them to:

| Path | Shell |
|------|--------|
| `/sail-finance/` | `@finos/sail-finance` |
| `/sail-one/` | `@finos/sail-one` |

Those trees are gitignored (`website/static/sail-*`, `packages/*/dist-docs`). Rebuild only the
copies with `npm run prepare-shells` from this package (or `SKIP_SHELL_BUILD=1` to re-copy an
existing `dist-docs`).
