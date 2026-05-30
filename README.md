# ab-testing-library

A monorepository containing a library for A/B testing and feature flags, along with a complete demo application (frontend, backend, and an admin panel for managing experiments).

**Library Documentation:** See [`ab-testing-lib/README.md`](./ab-testing-lib/README.md) for installation guide, API reference, examples, and configuration details.

---

## Getting Started

To install dependencies and start all services simultaneously, run:

```bash
npm install
npm run dev
```

## Note
This command builds the library and spins up all services in a single window: the library in watch mode, the React demo application, the backend, and the admin panel.

If you want to run specific services individually, you can use the frontend, backend, or admin scripts (refer to package.json for details).

## Repository Structure

| Package | Description |
| --- | --- |
| **`ab-testing-lib`** | The core library (Vanilla JS + React wrappers). Documentation: [`ab-testing-lib/README.md`](https://www.google.com/search?q=./ab-testing-lib/README.md) |
| **`demo-app`** | A demo client application built with React. |
| **`demo-app-backend`** | Demo backend service (serves experiment configurations, handles feature flags, and manages WebSocket connections). |
| **`demo-app-admin-panel`** | An administrative dashboard to create, manage, and edit experiments and feature flags. |

```

```
