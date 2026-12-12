# Rahmah Shop

Rahmah Shop — static storefront and admin panel with Cloudflare Workers API and KV storage.

## Deployment

This repository is configured for **Cloudflare Workers Builds**. Use `npx wrangler deploy` as the deploy command. The Worker entry point is `worker.js`; static website files are in `public/`; API modules are in `src/api/`.

Use `wrangler.toml` (TOML, not JSON/JSONC). Configure the `RAHMAH_KV` namespace and the `ADMIN_PASSWORD` / `ADMIN_SESSION_SECRET` secrets in Cloudflare.

See [CLOUDFLARE-WORKERS-SETUP-BN.md](./CLOUDFLARE-WORKERS-SETUP-BN.md) for the full Bengali setup guide.
