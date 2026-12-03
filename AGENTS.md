# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Cursor, Copilot, Gemini CLI) working in this repository. Humans read [CONTRIBUTING.md](./CONTRIBUTING.md) for the process and [the Development Guide](https://fdc3-sail.finos.org/docs/development) for the long form. This file is the short version an agent needs before it runs anything, plus the traps that cost real time here.

If this file and the code disagree, the code wins and this file is the thing to fix.

## What this repository is

An npm workspace monorepo for FDC3 Sail, a FDC3 Desktop Agent that runs in the browser. TypeScript, React 19, Vite, Vitest, Docusaurus for the docs site. Published packages are `@finos/sail-browser-agent` and `@finos/sail-platform`; everything else is internal or an example shell.

## Rules that break CI when ignored

1. **Install from the repository root only.** `npm install` at the root. Never `cd packages/<name> && npm install`: dev tooling is hoisted to the root `package.json` and a per-package install produces a tree CI does not have.
2. **Build before lint and typecheck.** `@finos/sail-browser-agent` and `@finos/sail-platform` type their entry points from `dist` (`"types": "./dist/index.d.mts"`), and `dist` is gitignored. On a clean checkout, running `npm run lint` before `npm run build` reports roughly 140 errors and `npm run typecheck` exits 2. This is not a bug in your change. Build first.
3. **`npm run validate` is the gate.** It runs format check, build, lint, typecheck, the docs conformance inventory check, the docs build, Vitest once, and the Cucumber suite. Run it before you report a change as done.
4. **Public packages must ship a LICENSE file.** CI runs `npm pack --dry-run` for every non-private `packages/*/package.json` and fails if `LICENSE` is missing from the tarball. A new public package needs its own `LICENSE` copy, not a reference to the repository root.
5. **Do not add a dependency silently.** Dependency additions need an issue and maintainer discussion (see the Dependency management section of the Development Guide). `npm run knip` reports unused files, exports and dependencies in CI with `--no-exit-code`, so it reports, it does not fail.
6. **Never commit generated output.** `dist`, `coverage`, `node_modules`, `website/.docusaurus`, and the per-package Playwright and Cucumber reports are gitignored. Do not force-add them.
7. **Changesets are the maintainers' job.** Contributors do not add one; maintainers cut releases from `.changeset/`.
8. **A CLA is required before merge.** A pull request from a fork is expected; a pull request with no FINOS CLA on file will sit.

## Commands

Run all of these from the repository root.

| Task | Command |
| --- | --- |
| Install | `npm install` (or `npm ci` for an exact lockfile install) |
| Full local gate | `npm run validate` |
| Unit tests, once | `npm test -- --run` |
| Unit tests, watch | `npm test` (watch is the default, so `-- --run` is not optional in CI) |
| Unit tests with coverage | `npm run build && npm test -- --run --coverage` |
| Desktop Agent Cucumber suite | `npm run test -w @finos/sail-headless-agent` |
| Conformance, FDC3 2.2 | `npm run test:browser:2.2 -w @finos/sail-conformance-harness` |
| Conformance, FDC3 3.0 | `npm run test:browser:3.0 -w @finos/sail-conformance-harness` |
| Build CI workspaces | `npm run build` |
| Build docs site | `npm run docs:build` |
| Lint | `npm run lint` (add `:fix` to write) |
| Format check | `npm run format` (add `:fix` to write) |
| Typecheck | `npm run typecheck` |
| Unused files, exports, deps | `npm run knip` |
| Local stack on :3000 | `npm run dev` |
| Docs site | `npm run docs:dev` |

`lint` and `format` are `vp` (vite-plus) subcommands: `vp lint` is Oxlint and reads `.oxlintrc.json`, `vp fmt` is Oxfmt and reads `.oxfmtrc.json`. There is no ESLint configuration in this repository, whatever an older doc says.

## Layout

```
packages/sail-browser-agent/        WCP Desktop Agent engine, published
packages/sail-platform/             Workspaces and layouts, published
packages/sail-headless-agent/       DACP engine plus Cucumber features (v2/, v3/)
packages/sail-conformance-harness/  FINOS toolbox Playwright runner
packages/sail-env/                  Host query and environment helpers
packages/sail-theme/                Brand tokens and assets
packages/sail-finance/              Finance example shell
packages/sail-one/                  Domain-neutral example shell
packages/sail-v2-web/               Previous Socket.IO shell, still a conformance host
website/                            Docusaurus docs, workspace @finos/sail-docs
```

Import boundaries are enforced by Oxlint in `.oxlintrc.json`: `sail-browser-agent` is the engine and must not import the platform or any shell; the example shells must not import each other. Share through `@finos/sail-theme` or the platform instead.

## Tests and coverage

Pick the suite that matches the change. Putting a test in the wrong suite means it does not run where the change is judged.

| Change | Suite | Location |
| --- | --- | --- |
| Package logic, stores, UI helpers | Vitest | `*.test.ts` beside the code, or the package `test/` folder |
| FDC3 Desktop Agent behaviour | Cucumber | `packages/sail-headless-agent/test/features/v2/` and `v3/` |
| End-to-end conformance against a running host | Playwright plus FINOS toolbox | `packages/sail-conformance-harness/e2e/` |

Gates, all on the pull request:

- New and changed lines: at least 80% covered (Codecov `patch` status).
- Overall coverage: no more than 1% lower than the base commit (Codecov `project` status).
- Overall floor: `statements 15, branches 12, functions 13, lines 14`, in `vitest.config.ts`. Raise the floor when coverage rises; do not lower it.

The Vitest coverage report excludes `packages/sail-headless-agent/**` (Cucumber covers it) and `packages/sail-conformance-harness/**` (it is a test suite). Do not chase coverage for those in Vitest.

## CI, job by job

`.github/workflows/ci.yml` runs, in this order: format check, build, public-package LICENSE check, lint, typecheck, knip, docs build, Vitest with coverage, Cucumber. A separate `codecov` job consumes the coverage artifact, and it is separate on purpose so the OIDC token is never present in the job that executes third-party npm code. `conformance.yml` runs the Playwright toolbox separately. The rest are `cve-scanning.yml`, `dependency-review.yml`, `dependency-diff.yml` with its comment companion, `OSPS.yml`, `ql.yml` (CodeQL), `release.yml`, `scorecard.yml` and `zizmor.yml`.

Do not add an unpinned action. Every `uses:` in these workflows is pinned to a commit SHA and `zizmor.yml` checks it.

## Conventions

- Branch from `main`, name it `feat/<topic>` or `fix/<topic>`.
- Commit subject follows `type(scope): subject (#<pr>)`: `feat(platform): add dockview layout save (#512)`, `docs(contributing): add test policy (#488)`. Types in use are `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`, `build`, `deps`.
- All changes arrive by pull request, including maintainers' own. Nothing is pushed to `main` directly.
- Public docs live in `website/docs/`. The conformance inventory pages under it are generated by `node scripts/generate-conformance-inventory.mjs`; `npm run conformance:inventory:check -w @finos/sail-docs` fails if the committed output is stale, so regenerate rather than hand-edit those pages.
- Prose style: short sentences, no marketing voice, no em dashes in documentation.

## Before you say a change is finished

```bash
npm run build
npm run validate
```

Then state which commands you ran and what they printed. If a step could not run in your environment, say which one and why, instead of reporting the gate as green. Two known local-only failure modes: Playwright suites need browsers installed, and the conformance suite needs a built host, so neither is a reason to skip `validate`.
