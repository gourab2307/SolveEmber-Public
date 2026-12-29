# SolveEmber

[![Launch SolveEmber](https://img.shields.io/badge/Open_live_demo-FF713D?style=for-the-badge)](https://solveember.onrender.com) [Browse problems](https://solveember.onrender.com/problems) · [Explore Concept Detective](https://solveember.onrender.com/detective)

Practice C++17 problems in the browser, test an idea against sample inputs, and use your submissions to decide what to study next.

![React](https://img.shields.io/badge/React-20232A?logo=react) ![Node.js](https://img.shields.io/badge/Node.js-20232A?logo=nodedotjs) ![Express](https://img.shields.io/badge/Express-20232A?logo=express) ![MySQL](https://img.shields.io/badge/MySQL-20232A?logo=mysql) ![TiDB](https://img.shields.io/badge/TiDB-20232A)

![SolveEmber landing page with an illustrative C++ palindrome check](docs/screenshots/landing.webp)

The **live demo** has 200 problems, 982 test cases, 50 algorithm patterns and 36 concepts. This public repository contains **two original sample problems** with public cases. The full catalog and hidden judge data stay private. The local sample supports catalog, pattern and concept browsing; it has no execution drivers or hidden tests. Registration, email delivery, GitHub sync and remote compilation are disabled by default.

## From a problem to a practice plan

### Write and test C++17

Open [Two Sum](https://solveember.onrender.com/problems/two-sum) to see the function signature, constraints and expected output alongside the Monaco editor. Run a sample or try custom input before submitting. The judge reports the verdict while keeping hidden case details private.

![Two Sum starter function in Monaco alongside the problem statement and public test case](docs/screenshots/workspace.webp)

### Decide what to study next

Concept Detective follows prerequisite relationships to suggest a learning order. A new account starts with unassessed concepts. Completed SolveEmber submissions help distinguish concepts that need more practice from those already mastered.

![Concept Detective showing a starting path for arrays and indexes before the first submission](docs/screenshots/concepts.webp)

<details>
<summary><strong>Explore the problem catalog and pattern library</strong></summary>

Search by title, filter by topic or difficulty, or pick a random unsolved problem.

![Search, difficulty filters and daily challenge in the problem catalog](docs/screenshots/problems.webp)

Compare techniques such as two pointers and sliding window, then open the problems mapped to each technique.

![Pattern cards showing difficulty counts and practice links](docs/screenshots/patterns.webp)

</details>

<details>
<summary><strong>See the coding activity dashboard</strong></summary>

The calendar combines SolveEmber submissions, GitHub contributions and solution commits from a connected LeetHub repository. LeetHub activity uses Git commit dates, which can differ from LeetCode submission dates.

![Twelve-month heatmap of combined coding activity](docs/screenshots/dashboard.webp)

</details>

## Architecture

One Express service on Render serves the React build and the API from the same origin. The browser sends session cookies to that API. Express handles authentication, progress tracking and requests to external services.

```mermaid
flowchart TD
  A[React and Monaco] -->|HTTPS| B[Express on Render]
  B -->|TLS| C[(TiDB Cloud)]
  B -->|C++17 jobs| D[OnlineCompiler]
  B -->|Verification emails| E[Brevo]
  B -->|Authorized activity| F[GitHub API]
```

## Engineering highlights

- **Coding workspace:** Monaco drafts, keyboard shortcuts, C++17 function drivers, per-case results and server-controlled validation in the live deployment.
- **Learning tools:** Searchable problems, DSA patterns and a prerequisite-based Concept Detective that uses completed submissions for personal recommendations.
- **Account security:** HTTP-only session cookies, CSRF protection, session versioning and single-use email codes for registration and recovery.
- **Execution safeguards:** Durable SQL quota reservations, bounded concurrency, early termination and hidden-case protection. Active-job tracking and request rate limits assume a single server instance.
- **Optional integrations:** GitHub App authorization, LeetHub history sync and transactional email.

## Tech stack

React 18, Vite 6, Monaco Editor, React Router 7, Node.js 20.19+, Express 5, mysql2, MySQL 8.4/TiDB and C++17 through a remote Judge0-compatible API. See [third-party notices](docs/THIRD_PARTY_NOTICES.md).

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

## Attribution and publication

The original CodeBench project is credited in [origin and attribution](docs/ATTRIBUTION.md). This repository does not include the production problem bank, hidden answers, or imported user activity. No project license has been added. See [public release notes](docs/PUBLIC_RELEASE.md) for remaining content review.
