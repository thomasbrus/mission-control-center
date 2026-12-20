# shadcn/ui monorepo template

This is a TanStack Start monorepo template with shadcn/ui.

## Adding components

To add components to your app, run the following command at the root of your `web` app:

```bash
pnpm dlx shadcn@latest add button -c apps/web
```

This will place the ui components in the `packages/ui/src/components` directory.

## Using components

To use the components in your app, import them from the `ui` package.

```tsx
import { Button } from "@workspace/ui/components/button";
```

## Deploying to Cloudflare Workers

The web app deploys to Cloudflare Workers via Nitro's `cloudflare_module` preset. `apps/web/wrangler.jsonc` enables `workers_dev`, so it is served from `https://pybricks-control-center.<account-subdomain>.workers.dev`.

From `apps/web`:

- `bun run cf:build` — Build for Cloudflare Workers
- `bun run cf:preview` — Build and preview locally with Wrangler (`wrangler dev`)
- `bun run cf:deploy` — Build and deploy (run `bunx wrangler login` first)

Pushes to `main` deploy automatically via GitHub Actions (`.github/workflows/deploy.yml`) once tests and lint pass. The workflow needs the `CLOUDFLARE_API_TOKEN` (an API token using the "Edit Cloudflare Workers" template) and `CLOUDFLARE_ACCOUNT_ID` repository secrets.
