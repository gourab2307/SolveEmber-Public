# SolveEmber

**Practice C++17 problems, learn recurring DSA patterns, and track your coding progress.**

[Live demo](https://solveember.onrender.com) · [Architecture](#architecture) · [Local setup](#local-setup)

SolveEmber is a full-stack coding practice application adapted from the original CodeBench academic project with the author's permission. The live deployment uses a private 200-problem catalog. This public repository includes **two original sample problems** so the interface and read-only learning APIs can run locally without publishing private judge cases.

## Features

- Monaco coding workspace with saved drafts, keyboard shortcuts, public sample runs, and submission results.
- Problem explorer, DSA pattern guides, prerequisite graph, and personal progress views.
- Authenticated sessions with HTTP-only cookies, CSRF protection, session versioning, and password recovery.
- C++17 function drivers, server-controlled validation, early termination, and remote execution through a Judge0-compatible provider.
- Durable MySQL execution quotas, plus optional GitHub App, LeetHub, and transactional email integrations.

The public sample supports catalog, pattern, and concept browsing. It has no execution drivers or hidden tests. Registration, email delivery, GitHub sync, and remote compilation are disabled by default.

## Architecture

```text
React + Monaco  ── same-origin /api ──>  Express
                                      ├─> MySQL-compatible database
                                      ├─> remote compiler (optional)
                                      ├─> GitHub App (optional)
                                      └─> Brevo email (optional)
```

In production, Express serves the Vite build and API from one origin. Database and provider credentials stay server-side. The judge selects drivers on the server, limits concurrent jobs, accounts for quota in SQL, and keeps hidden cases out of API responses. Durable quota accounting survives restarts; active-job tracking and request rate limits assume a single server instance.

## Tech stack

React 18, Vite 6, Monaco Editor, React Router 7, Node.js 20.19+, Express 5, mysql2, MySQL 8.4/TiDB, and C++17 through a remote Judge0-compatible API. See [third-party notices](docs/THIRD_PARTY_NOTICES.md).

## Local setup

Use a **new, disposable** local MySQL 8.4-compatible database. The schema file selects `codebench_cpp`; the create command fails if that database already exists.

```sh
npm --prefix server ci
npm --prefix frontend ci
mysql -u root -p -e "CREATE DATABASE codebench_cpp CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
mysql -u root -p codebench_cpp < database/cpp_migration/01_create_schema.sql
mysql -u root -p codebench_cpp < database/public_sample/seed.sql
cp server/.env.example server/.env
```

Create a local database user with `SELECT` access to `codebench_cpp`, and set its `DB_USER` and `DB_PASSWORD` in `server/.env`. Generate a local `JWT_SECRET` with `openssl rand -hex 32`. Keep `DB_SSL=false`, `GITHUB_ENABLED=false`, `EMAIL_OTP_ENABLED=false`, `JUDGE0_ENABLED=false`, and `ORACLE_EXECUTION_ENABLED=false` for the sample.

Run these in separate terminals:

```sh
npm run dev:server
npm run dev:frontend
```

Open `http://127.0.0.1:3000`. The sample has two problems, two public test cases, one pattern, and two concepts. No account or external service is needed to browse it.

## Production build

```sh
npm run build
npm start
```

See [deployment configuration](docs/PRODUCTION_DEPLOYMENT.md). Full Run and Submit require the separately maintained private catalog and verified judge manifests. The public build fails closed if production execution is enabled without those manifests.

## Screenshots

- Landing page — screenshot placeholder.
- Problem workspace — screenshot placeholder.
- Patterns and Concept Detective — screenshot placeholder.
- Activity dashboard — screenshot placeholder.

## Attribution and publication

The original CodeBench project is credited in [origin and attribution](docs/ATTRIBUTION.md). This repository does not include the production problem bank, hidden answers, or imported user activity. No project license has been added. See [public release notes](docs/PUBLIC_RELEASE.md) for remaining content review.
