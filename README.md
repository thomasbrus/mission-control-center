# Pybricks Control Center

Control your Pybricks hub, motors, and sensors over Bluetooth, built with TanStack Start and Cloudflare Workers.

## Features

- **Live telemetry** — Watch motor angles, speeds, and sensor readings update in real time.
- **Motor control** — Run motors with rotation sensors directly from the browser.
- **Gamepad driving** — Map controller sticks, triggers, and buttons to your motors.
- **Multiple hubs** — Connect several hubs at once and control them side by side.
- **Interactive demo** — Try motors and sensors on all six ports without a hub.

## Requirements

- A browser with Web Bluetooth support (Chrome, Edge, or Opera)
- A hub running Pybricks firmware (tested with Pybricks v4.1 beta on the SPIKE Prime Hub, Robot Inventor Hub, and Technic Hub)

## Getting Started

1. Install dependencies:
   ```bash
   bun install
   ```
2. Start the dev server:
   ```bash
   bun run dev
   ```
3. Open [http://pybricks-control-center.localhost:3000/](http://pybricks-control-center.localhost:3000/).

## Project Structure

- [`apps/web`](apps/web) — The web app
- [`packages/client`](packages/client) — Bluetooth client and the program that runs on the hub ([`runtime.py`](packages/client/runtime/runtime.py))
- [`packages/ui`](packages/ui) — Shared UI components

## Scripts

- `bun run dev` — Start development server
- `bun run build` — Build for production
- `bun run test` — Run tests with Vitest
- `bun run lint` — Run ESLint
- `bun run typecheck` — Type-check all packages
- `bun run format` — Format with Prettier
- `bun run format:check` — Check Prettier formatting

## Deploying to Cloudflare Workers

`apps/web/wrangler.jsonc` enables `workers_dev`, so the app is served from `https://pybricks-control-center.<account-subdomain>.workers.dev`.

From `apps/web`:

- `bun run cf:build` — Build for Cloudflare Workers (`NITRO_PRESET=cloudflare_module`)
- `bun run cf:preview` — Build and preview locally with Wrangler (`wrangler dev`)
- `bun run cf:deploy` — Build and deploy (run `bunx wrangler login` first)

Pushes to `main` deploy automatically via GitHub Actions ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)) once tests and lint pass. The workflow needs the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets. Create the token from the Worker's settings under "API token for external CI/CD", which limits it to deploying this Worker only.
