# Rahmah Shop

Rahmah Shop — static storefront and admin panel with Cloudflare Workers API and KV storage.

## Deployment

This repository is configured for **Cloudflare Workers Builds**. Use `npx wrangler deploy` as the deploy command. The Worker entry point is `worker.js`; static website files are in `public/`; API modules are in `src/api/`.

Use `wrangler.toml` (TOML, not JSON/JSONC). Configure the existing `RAHMAH_KV` namespace in Cloudflare. The admin password hash and signing key are stored in a separate private KV record (`rahmah-admin-auth-v1`); `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` Worker secrets are not required. See the Bengali setup guide for one-time initialization.

See [CLOUDFLARE-WORKERS-SETUP-BN.md](./CLOUDFLARE-WORKERS-SETUP-BN.md) for the full Bengali setup guide.
