# @finos/fdc3-sail-web (`sail-v2-web`)

Previous Socket.IO-based Sail UI. Still runnable and still a conformance host, but the supported product path for new hosts is the browser-resident shells (`sail-one`, `sail-finance`). See the [sail-v2-web docs](https://fdc3-sail.finos.org/docs/packages/sail-v2-web/overview).

Run it from the monorepo root with `npm run dev:v2`.

## Key Technologies

- **TypeScript** — client, server, and shared protocol types
- **React 18** and **`react-widgets`** — UI shell and widgets
- **Express 5** — server and Vite integration (`vite-express`)
- **Socket.IO 4** and **`ws`** — Desktop Agent transport between browser and server
- **Gridstack 10** — grid layout
- **`@finos/sail-headless-agent` / `@finos/sail-env`** — FDC3 2.2 / 3.0 DACP engine and bootstrap helpers
- **`pino`** — server logging; **`uuid`**, **`color`**, and **`pretty-print-json`** — supporting utilities
- **Vitest**, **fast-check**, and **PM2** — unit/property tests and process management

## License

Copyright 2025 FINOS. Distributed under the Apache 2.0 License.
