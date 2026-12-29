# Single-origin production deployment

Use Node.js 20.19 or newer. Deploy the repository root as one Node service with a persistent MySQL database. No separate static frontend host or production Vite proxy is needed.

```sh
npm run build
npm start
```

The root build uses the existing server and frontend lockfiles and writes `frontend/dist`. `npm start` runs Express from `server/`; in production it serves that build after all `/api` routes. React Router page URLs refresh through `index.html`. Set `NODE_ENV=production`; `PORT` is supplied by the host and `HOST` defaults to `0.0.0.0` in production. The server fails at startup if the frontend build is missing.

Set `FRONTEND_ORIGIN` and `API_ORIGIN` to the same public HTTPS origin, for example `https://solveember.example` (no trailing slash). Keep `JWT_SECRET`, MySQL settings, GitHub App secrets and OnlineCompiler credentials as server-side environment variables. Set `GITHUB_APP_CALLBACK_URL` to that origin plus `/api/connections/github/callback`, and register the same URL in the GitHub App. Use the existing reviewed migrations and seeded data before opening the service; retain database backups and stable encryption keys. Do not put secrets in Vite variables or `frontend/dist`.

HTTPS must terminate at the hosting edge. Session and CSRF cookies are Secure in production, and modifying API requests require the configured Origin and CSRF token. Health endpoint: `/api/health`; database check: `/api/health/db`. The development servers remain separate on ports 3000 and 5050 using Vite's `/api` proxy.

## Render environment

Required: `NODE_ENV=production`, `FRONTEND_ORIGIN` and `API_ORIGIN` set to the same public HTTPS origin, `JWT_SECRET` (at least 32 characters), `DB_HOST` (remote host), `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and `DB_SSL=true`. Render supplies `PORT`; the application binds `0.0.0.0`. The database TLS connection verifies the server certificate using system trust or an optional absolute `DB_SSL_CA_PATH`. Set `DB_POOL_LIMIT` and `DB_QUEUE_LIMIT` if the default 5 connections and 20 queued requests do not fit the database plan. Do not set `HOST` to a loopback address in production.

Optional GitHub integration: set `GITHUB_ENABLED=true` and all four `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_CALLBACK_URL`, and `GITHUB_TOKEN_ENCRYPTION_KEY` (64 hexadecimal characters). The callback must match the public HTTPS origin. Set `GITHUB_ENABLED=false` to disable it. Optional compiler execution: set `JUDGE0_ENABLED=true`, `JUDGE0_PROVIDER=onlinecompiler`, `JUDGE0_BASE_URL`, `JUDGE0_AUTH_TOKEN`, and `JUDGE0_CPP_LANGUAGE_ID=105`. Its CPU, wall-time, memory, polling and quota variables are listed in `server/.env.example`; configure them only server-side. Keep `JUDGE0_ENABLED=false` until migration 15 and the quota readiness check pass. `ACTIVITY_TIMEZONE` defaults to `Asia/Kolkata`. The corrected and oracle data verification flags remain `CODEBENCH_CORRECTED_CASES_V1` and `CODEBENCH_ORACLE_CASES_V1` after their reviewed migrations.

Use `/api/health` for liveness and `/api/health/ready` for readiness. Readiness checks MySQL and local execution/quota configuration without contacting the compiler. Render's HTTPS proxy is trusted as one hop for client-IP rate limiting; do not expose the Node port directly. Deploy one Node instance: execution concurrency, rate-limit buckets and active formal-job tracking remain process-local. MySQL quota budgets remain durable. `ORACLE_EXECUTION_ENABLED` defaults to false in production, disabling problems 46 and 56 because oracle helpers share a process with submitted code. Enabling them does not add isolation.
