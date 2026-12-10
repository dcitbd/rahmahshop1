# Rahmah Shop

Rahmah Shop — static storefront and admin panel with Cloudflare Workers API and KV storage.

## Deployment

This repository is configured for **Cloudflare Workers Builds**. Use `npx wrangler deploy` as the deploy command. The Worker entry point is `worker.js`; static website files are in `public/`; API modules are in `src/api/`.

Use `wrangler.toml` (TOML, not JSON/JSONC). Configure the existing `RAHMAH_KV` namespace. Admin credentials are initialized in that KV database on first login; `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` secrets are not required.

See [CLOUDFLARE-WORKERS-SETUP-BN.md](./CLOUDFLARE-WORKERS-SETUP-BN.md) for the full Bengali setup guide.
