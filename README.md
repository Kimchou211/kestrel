# Kestrel Desk

Kestrel Desk is a React + Vite trading dashboard served by Cloudflare Workers Static Assets. Its Hono Worker API uses Neon PostgreSQL for persistence and Firebase Google sign-in for authentication.

## Local development

1. Install dependencies with `npm install`.
2. Ensure `.dev.vars` contains local secrets. In this workspace it has the seven original secret keys copied from the archive; on a fresh clone, copy `.dev.vars.example` and fill it with local development credentials.
3. Run `npm run dev`. It starts both the Wrangler API on port 8787 and Vite on port 5173.
4. To run either process separately, use `npm run dev:worker` or `npm run dev:frontend`.

The Vite server proxies `/api` requests to `http://localhost:8787`, so the frontend calls the same origin and `/api` paths work on port 5173. `VITE_API_BASE_URL` can override this for a separately hosted API.

## Deployment

See [Cloudflare deployment and operations](docs/cloudflare-deploy.md) for Neon setup, secrets, migrations, Worker deployment, custom domains, MT5 Tunnel setup, and platform limits.
