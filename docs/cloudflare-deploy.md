# Cloudflare deployment and operations

Kestrel Desk deploys as a Vite-built SPA on Workers Static Assets, with API requests handled first by the Hono Worker. Read-only live market data and streamed AI analysis using verified live MT5 snapshots are available without signing in and are rate-limited per visitor IP; guest analysis uses the configured default model and does not include private journal lessons. Account details and user-owned records remain protected by Firebase ID tokens. Neon PostgreSQL is the source of truth for user-owned signals, journal entries, and backtest runs. Do not put credentials in the frontend or commit `.dev.vars` / `.env`.

The configured compatibility date is `2026-12-09`, the latest date accepted by the installed/current `wrangler@4.172.1` at validation time. The machine date is `2026-12-10`, but Wrangler rejects that date as unsupported; recheck and advance the date after Cloudflare runtime metadata supports it.

## Local development

Prerequisites: Node.js and npm.

```powershell
npm install
```

The restored local `.env` and `.dev.vars` are ignored by Git. `.dev.vars` contains the seven secret values copied from the original `.env`; do not replace it with `.dev.vars.example` in this workspace. For a fresh clone, copy `.dev.vars.example` and fill it with local/test credentials. Run `npm run dev` to start both Wrangler and Vite, or run `npm run dev:worker` and `npm run dev:frontend` in separate terminals. Vite proxies `/api` to Wrangler on port 8787. Use a Neon development branch, not production.

Useful checks:

```powershell
npm run lint
npm run build
npx wrangler deploy --dry-run
```

The regular npm install completed without `--legacy-peer-deps`; it is not required for this lockfile.

## New-account deployment

1. **Create the Neon database.** Create a Neon project and a separate test branch for the first migration. This project is configured for `aws-ap-southeast-1` placement; keep the Neon compute in that region where available. Copy the branch connection string for the migration and Worker secret.
2. **Authenticate Wrangler.** From the project root:

   ```powershell
   npx wrangler login
   npx wrangler whoami
   ```

3. **Configure public Worker values.** Edit the `vars` in `wrangler.jsonc` before deployment. Set `APP_URL` to the final HTTPS frontend origin and set `MT5_BRIDGE_URL` to the bridge's HTTPS Cloudflare Tunnel URL (or leave it empty until the bridge is available). Keep public values out of the secrets list.
4. **Create the Worker, then set Worker secrets.** Local `.env` and `.dev.vars` files are not uploaded to Cloudflare. The first deployment can create the Worker without secrets; integrations that need missing secrets will remain unavailable until they are configured. After the first deployment, open **Workers & Pages → kestrel → Settings → Variables and Secrets** and add the needed values as secrets. Alternatively, run the commands below from the project root and provide each value to Wrangler's prompt. The values are intentionally not printed in this guide or stored in `wrangler.jsonc`.

   ```powershell
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put DEEPSEEK_API_KEY
   npx wrangler secret put MT5_BRIDGE_TOKEN
   npx wrangler secret put NEON_DATABASE_URL
   npx wrangler secret put OPENAI_API_KEY
   npx wrangler secret put SELF_HOSTED_LLM_API_KEY
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_CHAT_ID
   ```

   Configure the secrets for the integrations you use. `MT5_BRIDGE_TOKEN` must match the token set on the MT5 bridge machine. `FIREBASE_PROJECT_ID` is a public Worker variable and must match the Firebase web app's project.

5. **Run the migration only against the test branch first.** In PowerShell, enter the branch URL as a secure prompt, run the migration, then clear the process environment variable:

   ```powershell
   $secureUrl = Read-Host "Neon test-branch connection string" -AsSecureString
   $env:NEON_DATABASE_URL = [System.Net.NetworkCredential]::new('', $secureUrl).Password
   npm run db:migrate
   Remove-Item Env:\NEON_DATABASE_URL
   Remove-Variable secureUrl
   ```

   Inspect the resulting tables (`kestrel_signals`, `kestrel_journal_entries`, and `kestrel_backtest_runs`) in Neon. The migration is idempotent and adds nullable `user_id` columns; rows without an owner remain hidden from signed-in users. After checking the test branch, repeat against the intended production branch only when ready.
6. **Build and deploy.**

   ```powershell
   npm run lint
   npm run build
   npx wrangler deploy --dry-run
   npm run deploy
   ```

   The deploy script builds the SPA and publishes the Worker/assets. Confirm the deployment in the Cloudflare dashboard and verify the four local endpoint checks listed below against the deployed URL. The dry run checks packaging and configured bindings; it is not a live deployment test.
7. **Add a custom domain.** In Cloudflare, open **Workers & Pages → your Worker → Settings → Domains & Routes → Add Custom Domain**, select a domain in your Cloudflare zone, and wait for the domain to become active. Update `APP_URL` in `wrangler.jsonc` to that exact HTTPS origin and deploy the updated configuration. The Worker CORS policy allows only `APP_URL` and its own origin.
8. **Run MT5 separately on Windows.** Install/run `mt5_bridge_agent.py` on the Windows machine with MetaTrader 5. Set the same randomly generated `MT5_BRIDGE_TOKEN` in the bridge process environment and Cloudflare Worker secret. Use a Cloudflare Tunnel to expose the bridge; do not open a router port. For a short-lived connectivity test, `cloudflared tunnel --url http://127.0.0.1:8765` creates a temporary URL. For production, create a named Tunnel and bind a stable hostname to the local bridge, then set that HTTPS origin as `MT5_BRIDGE_URL` and deploy. The bridge checks the bearer token on every request.

## Environment values

| Name | Location | Purpose / status |
| --- | --- | --- |
| `DEFAULT_LLM_PROVIDER` | Worker var | Default model provider |
| `GEMINI_MODEL` | Worker var | Gemini model name |
| `DEEPSEEK_BASE_URL` | Worker var | DeepSeek API endpoint |
| `OPENAI_BASE_URL` | Worker var | OpenAI-compatible endpoint |
| `SELF_HOSTED_LLM_URL` | Worker var | Optional self-hosted endpoint |
| `MT5_BRIDGE_URL` | Worker var | Optional HTTPS Tunnel URL; not a credential |
| `DEFAULT_STRICT_MODE` | Worker var | Default analysis strictness |
| `DEFAULT_ACCOUNT_BALANCE` | Worker var | Default analysis balance |
| `DEFAULT_RISK_PER_TRADE_PCT` | Worker var | Default risk percentage |
| `APP_URL` | Worker var | Allowed frontend origin for CORS |
| `FIREBASE_PROJECT_ID` | Worker var | Public Firebase project identifier used for JWT validation |
| `MT5_SYMBOL_SUFFIX` / `MT5_ACCOUNT_SERVER` | Worker vars | Optional bridge defaults |
| `VITE_API_BASE_URL` | Frontend build-time, optional | API origin; defaults to `""` (same origin). Never put secrets in `VITE_` variables. |
| `GEMINI_API_KEY` | Worker secret | Gemini credential |
| `DEEPSEEK_API_KEY` | Worker secret | DeepSeek credential |
| `OPENAI_API_KEY` | Worker secret | OpenAI credential |
| `SELF_HOSTED_LLM_API_KEY` | Worker secret | Optional self-hosted provider credential |
| `NEON_DATABASE_URL` | Worker secret | Neon connection string |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | Worker secrets | Telegram delivery credentials |
| `MT5_BRIDGE_TOKEN` | Worker secret and bridge machine environment | Shared bearer token; set it independently in each location |
| `HYPERDRIVE` | Optional Worker binding | Optional Hyperdrive binding for Neon. If enabled, add the binding and its ID to Wrangler config and regenerate Worker types with `npx wrangler types`. Without it, the Worker uses Neon HTTP queries. |
| `DATABASE_URL`, browser Telegram tokens, Firebase Admin credentials | Removed | `DATABASE_URL` is removed; `NEON_DATABASE_URL` is the only database URL. Firebase web config remains public and is used only for Auth. |
| `MT5_TERMINAL_PATH` | Worker var | Restored from the original environment configuration; MT5 itself still runs on the separate Windows bridge. |

`.dev.vars.example` contains placeholders only. `.env` and `.dev.vars` are both ignored. Worker code reads bindings through `env`; do not use `process.env` in Worker code.

## Verification status

From the project root, start the local Worker:

```powershell
npx wrangler dev --port 8787
```

In another terminal:

```powershell
curl.exe -i http://127.0.0.1:8787/api/health
curl.exe -i http://127.0.0.1:8787/
curl.exe -i http://127.0.0.1:8787/api/analyze
curl.exe -i -X POST http://127.0.0.1:8787/api/alerts/telegram
```

Expected: health and `/` return 200; unauthenticated analysis and Telegram requests return 401. An authenticated Worker API call needs a valid Firebase ID token. Do not run `db:migrate` against an unknown or production database while validating locally.

## Runtime limits and deferred work

- Workers enforce CPU and wall-time limits. On the Free plan CPU time is limited to 10 ms; Paid plan requests have a 30-second CPU default (configurable up to the plan's documented cap). Network waits for LLM/Neon calls do not count as CPU, but the overall request still has a wall-time ceiling. Analysis is streamed over SSE; streaming does not extend CPU limits.
- Backtests are currently bounded synchronous requests with a maximum one-year lookback and capped simulation inputs. This avoids unbounded CPU work in a request. Large historical workloads should be moved to a Queue consumer or a Durable Object workflow, with progress/results persisted to Neon and returned asynchronously; that queued workflow is not implemented yet.
- MT5 requires the separately running Windows bridge and network reachability through a Cloudflare Tunnel. When unavailable, market responses identify `LIVE_SYNTHETIC_FEED` rather than claiming the feed is live.
- Hyperdrive is optional. Neon HTTP is the default for individual queries; the optional Hyperdrive code uses a request-scoped PostgreSQL client for database operations that need it. Never retain a client or socket globally across Worker requests.

## Operational notes

- Neon rows created before ownership was added have `user_id = NULL` and intentionally are not shown to users. No automatic ownership assignment is performed.
- Firebase is authentication only. Firestore rules are archived under `docs/`; Firestore is not a runtime persistence path.
- Avoid uploading `.env`, `.dev.vars`, Python `__pycache__`, or a checked-in `dist/`. `npm run build` regenerates `dist/` for deployment.
