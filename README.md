# Rahmah Shop

Rahmah Shop — static storefront and admin panel with Cloudflare Workers API and KV storage.

## Deployment

This repository is configured for **Cloudflare Workers Builds**. Use `npx wrangler deploy` as the deploy command. The Worker entry point is `worker.js`; static website files are in `public/`; API modules are in `src/api/`.

Use `wrangler.toml` (TOML, not JSON/JSONC). Keep the existing `RAHMAH_KV` namespace binding for shared products, settings, stock, and orders. The Admin login password is verified by the Worker and does not use KV or Cloudflare password/session secrets.

Default Admin password: `Rahmah2026`. The password verifier and session-signing material are in `src/api/_lib/auth.js`; keep this source repository private.

See [CLOUDFLARE-WORKERS-SETUP-BN.md](./CLOUDFLARE-WORKERS-SETUP-BN.md) for the full Bengali setup guide.
