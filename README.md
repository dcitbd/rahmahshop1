# Rahmah Shop

Rahmah Shop storefront and admin application for Cloudflare Workers Static Assets.

## Cloudflare deployment

Deploy the repository as a Cloudflare Worker using `worker.js` and `wrangler.toml`. Bind the existing KV namespace to `RAHMAH_KV`; retain the same namespace that stores the current shop data.

## Admin login

The admin login has one Password field and accepts either of the two configured passwords. No Username or User ID is used. Passwords are stored as PBKDF2-SHA-256 hashes in separate text-only KV values. The session signing key is stored in a third text-only KV value. No `ADMIN_PASSWORD` or `ADMIN_SESSION_SECRET` Worker secrets are required.

Create the three KV entries listed in `CLOUDFLARE-WORKERS-SETUP-BN.md`. Do not commit the private values file to a public Git repository.
