<p align="left">
  <img src="apps/web/public/favicon.svg" alt="Mission Control Center rocket icon" width="56" height="56" />
</p>

# Mission Control Center

**The web-based control center for LEGO robotics.**

[missioncontrolcenter.app](https://missioncontrolcenter.app)

A browser-based control and monitoring environment for the LEGO robotics ecosystem, including official LEGO hardware and compatible third-party hardware. Built with TanStack Start and Cloudflare Workers.

## Features

- **Motor and sensor control** — Run motors and inspect sensors directly from the browser.
- **Live telemetry** — Watch motor angles, speeds, loads, and sensor readings update in real time.
- **Gamepad driving** — Map controller sticks, triggers, buttons, keyboard keys, or on-screen controls to your motors.
- **Multiple hub connections** — Connect several hubs at once and control them side by side.
- **Hardware experimentation and simulation** — Try motors and sensors in an interactive demo without a physical hub.

## Requirements

- A browser with Web Bluetooth support (Chrome, Edge, or Opera)
- Currently supports hubs running [Pybricks](https://pybricks.com/) firmware (tested with Pybricks v4.1 beta on the SPIKE Prime Hub, Robot Inventor Hub, and Technic Hub)

## Getting Started

1. Install dependencies:
   ```bash
   bun install
   ```
2. Start the dev server:
   ```bash
   bun run dev
   ```
3. Open [http://mission-control-center.localhost:3000/](http://mission-control-center.localhost:3000/).

## Project Structure

- [`apps/web`](apps/web) — The web app
- [`packages/client`](packages/client) — Bluetooth client and hub runtime ([`runtime.py`](packages/client/runtime/runtime.py))
- [`packages/ui`](packages/ui) — Shared UI components

## Scripts

- `bun run dev` — Start development server
- `bun run build` — Build for production
- `bun run test` — Run tests with Vitest
- `bun run lint` — Run ESLint
- `bun run typecheck` — Type-check all packages
- `bun run format` — Format with Prettier
- `bun run format:check` — Check Prettier formatting
- `bun run ci` — Run the full CI check suite (client build, typecheck, format check, tests, lint)
- `bun run cf:build` — Build for Cloudflare Workers (`NITRO_PRESET=cloudflare_module`)
- `bun run cf:preview` — Build and preview locally with Wrangler (`wrangler dev`)
- `bun run cf:deploy` — Build and deploy to Cloudflare Workers (`wrangler deploy`)
- `bun run ship` — Run `ci`, push to Git, and deploy to Cloudflare Workers

## Deploying to Cloudflare Workers

`apps/web/wrangler.jsonc` configures the `mission-control-center` Worker with the `missioncontrolcenter.app` custom domain (`workers_dev` disabled).

1. Authenticate Wrangler locally (once):
   ```bash
   bunx wrangler login
   ```
2. Run CI checks, push, and deploy:
   ```bash
   bun run ship
   ```
   Or deploy without pushing via `bun run cf:deploy`.

GitHub Actions runs `bun run ci` on pushes to `main` and pull requests.
