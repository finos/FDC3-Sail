# @finos/fdc3-sail-web

The previous Sail web shell: a Node server hosting the headless Desktop Agent, with a React client connected over Socket.IO. Still used as a conformance host.

## Documentation

[fdc3-sail.finos.org/docs/packages/sail-v2-web/overview](https://fdc3-sail.finos.org/docs/packages/sail-v2-web/overview)

## Development

```bash
npm run dev:v2       # from monorepo root
```

## Key technologies

- **TypeScript**, run on the server with **tsx**
- **React 18** — client UI
- **Express 5** with **vite-express** — server and dev integration
- **Socket.IO** and **ws** — client/server messaging
- **Gridstack** — grid layout for panels
- **react-widgets** — form controls
- **CSS Modules** — styling
- **Pino** — logging
- **[`@finos/sail-headless-agent`](../sail-headless-agent/README.md)** and **[`@finos/sail-env`](../sail-env/README.md)**
- **Vite+** — client build
- **Vitest** with **fast-check** — unit and property-based tests
- **PM2** — production process management

## License

Copyright 2025–2026 FINOS. Distributed under the Apache 2.0 License.
