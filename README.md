<div align="center">
  <img src="apps/web/public/favicon.svg" alt="Mission Control Center logo" width="64" height="64" />
  <h1>Mission Control Center</h1>
  <p><strong>The web-based control center for LEGO robotics.</strong></p>
  <p><a href="https://missioncontrolcenter.app">missioncontrolcenter.app</a></p>
</div>

Connect LEGO hubs running [Pybricks](https://pybricks.com/) over Web Bluetooth to control motors, monitor live sensor telemetry, and drive from your browser.

<a href="https://missioncontrolcenter.app/hubs">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/hubs-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/hubs-light.png" />
    <img alt="Mission Control Center hub overview showing battery, IMU, status light, and connected ports" src="docs/screenshots/hubs-dark.png" />
  </picture>
</a>

<table>
  <tr>
    <td width="50%">
      <a href="https://missioncontrolcenter.app/motors-sensors">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/motors-sensors-dark.png" />
          <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/motors-sensors-light.png" />
          <img alt="Motors and sensors view with live telemetry chart and speed controls" src="docs/screenshots/motors-sensors-dark.png" />
        </picture>
      </a>
    </td>
    <td width="50%">
      <a href="https://missioncontrolcenter.app/controls">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/controls-dark.png" />
          <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/controls-light.png" />
          <img alt="Gamepad driving controls with live wireless controller input visualization" src="docs/screenshots/controls-dark.png" />
        </picture>
      </a>
    </td>
  </tr>
</table>

## Features

- **Motor and sensor control** — Run motors and inspect sensors directly from the browser.
- **Live telemetry** — Watch motor angles, speeds, loads, and sensor readings update in real time.
- **Gamepad driving** — Map controller sticks, triggers, buttons, keyboard keys, or on-screen controls to your motors.
- **Multiple hub connections** — Connect several hubs at once and control them side by side.
- **Hardware experimentation and simulation** — Try motors and sensors in an interactive demo without a physical hub.

## Requirements

- A browser with Web Bluetooth support (Chrome, Edge, or Opera)
- Currently supports hubs running [Pybricks](https://pybricks.com/) firmware (tested with Pybricks v4.1 beta on the SPIKE Prime Hub, Robot Inventor Hub, and Technic Hub)

---

## Development & Deployment

Built with TanStack Start and Cloudflare Workers.

### Getting Started

1. Install dependencies:
   ```bash
   bun install
   ```
2. Start the dev server:
   ```bash
   bun run dev
   ```
3. Open [http://mission-control-center.localhost:3000/](http://mission-control-center.localhost:3000/).

### Project Structure

- [`apps/web`](apps/web) — TanStack Start web app
  - [`src/routes`](apps/web/src/routes) — Page routes (`/setup`, `/hubs`, `/motors-sensors`, `/controls`, `/console`)
  - [`src/lib/hub-registry.ts`](apps/web/src/lib/hub-registry.ts) — Multi-hub connection state and lifecycle
  - [`src/lib/gamepad/engine.ts`](apps/web/src/lib/gamepad/engine.ts) — Gamepad, keyboard, and on-screen drive loop
  - [`messages/en.json`](apps/web/messages/en.json) — UI copy (compiled with Paraglide JS)
- [`packages/client`](packages/client) — Web Bluetooth client, binary protocol, and simulated hub
  - [`src/protocol/codec.ts`](packages/client/src/protocol/codec.ts) — Binary packet encoding/decoding shared with `runtime.py`
  - [`src/ble/flasher.ts`](packages/client/src/ble/flasher.ts) — Uploads and starts `runtime.py` on a hub over BLE
  - [`src/devices/hub.ts`](packages/client/src/devices/hub.ts) — High-level hub, motor, and sensor API
  - [`src/devices/simulated-hub.ts`](packages/client/src/devices/simulated-hub.ts) — Simulated hub for demo mode
- [`packages/client/runtime/runtime.py`](packages/client/runtime/runtime.py) — MicroPython control program uploaded to hubs to execute commands and stream telemetry
- [`packages/ui`](packages/ui) — Shared UI components and theme styles ([`globals.css`](packages/ui/src/styles/globals.css))

### Scripts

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

### Deploying to Cloudflare Workers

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
