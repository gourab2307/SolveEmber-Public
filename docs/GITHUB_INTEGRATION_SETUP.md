# GitHub App connection foundation

This guide covers account connection and repository selection. Historical synchronization is prepared separately in [LEETHUB_HISTORY_SYNC.md](LEETHUB_HISTORY_SYNC.md); its migration has not been applied.

## Reference repository audit

Read-only inspection of a public LeetHub repository on 2026-12-27 found `.cpp` files, a `stats.json`, a root `README.md`, and per-problem READMEs in zero-padded numeric slug folders. A per-problem README can contain a difficulty heading; the root README can contain topic tables. These formats are useful compatibility signals, but users' LeetHub repositories can vary.

The repository has 429 commits from 2026-07-15 to 2026-12-26, so repository history is available for those dates only. Solution commits use messages such as `Time: ... Space: ... - LeetHub`. Separate `Create README - LeetHub`, `Update README - Topic Tags`, and `Updated stats` commits change metadata. The current history has no C++ solution path modified more than once, though future or other users' repositories may have duplicate solution commits. A later importer must deduplicate by repository ID, problem slug and commit, and use changed solution files rather than commit-message text alone. `stats.json` is a generated snapshot (currently reports 29 Easy, 59 Medium, 19 Hard), not a trustworthy per-day activity log. Root topic tags and README metadata may be edited after a solve. Commit timestamps show repository activity, not proof of the original LeetCode acceptance time.

## GitHub App registration

In GitHub **Settings → Developer settings → GitHub Apps → New GitHub App**, register an app manually. Set a user authorization callback URL exactly matching `GITHUB_APP_CALLBACK_URL`. For local development use `http://127.0.0.1:5050/api/connections/github/callback`; set the app Homepage URL to `http://127.0.0.1:3000`. Configure installation target as needed for multiple users and allow users to choose repositories. Enable expiring user tokens. Grant **Repository metadata: read** (implicit) and **Repository contents: read** to inspect solution trees and, in a later phase, read commits/files. No write permissions, organization permissions or account email permission are needed. Future synchronization can subscribe to `push`, `installation`, `installation_repositories`, and `github_app_authorization` webhooks; no webhook handler is enabled in this phase. Use a verified HTTPS webhook URL and signature validation when implementing them.

GitHub App user authorization uses the authorization-code flow with S256 PKCE and a random state tied to the SolveEmber session. The state expires after 10 minutes and is consumed once in the database. GitHub credentials and user/refresh tokens stay on the server; token payloads and PKCE verifiers are encrypted with AES-256-GCM at rest. Repository lists come from the user's accessible app installations, and repository selection validates membership again. The GitHub account ID is unique across SolveEmber accounts. Disconnect revokes the GitHub app authorization grant before removing local records.

Current implementation deliberately does not treat a root README or `stats.json` alone as proof of a LeetHub repository: selecting a repository requires at least one numbered problem folder containing both `README.md` and a recognizable solution file. A truncated GitHub tree is rejected. No historical activity is synchronized yet. Token refresh is available for interactive listing; distributed refresh coordination and webhook reconciliation belong to the later sync phase.

## Local configuration

1. Back up `codebench_cpp`. Review `database/cpp_migration/migrations/11_github_connections.sql` and apply it manually when ready with `mysql -u root -p codebench_cpp < database/cpp_migration/migrations/11_github_connections.sql` from the project root. It creates only `github_connections`, `github_selected_repositories`, and `github_oauth_states`. The app does not apply migrations automatically. MySQL DDL is not covered by an ordinary transaction, so restore from the backup if a partial application needs recovery.
2. Copy the four `GITHUB_...` placeholders from `server/.env.example` into `server/.env` without changing existing database, JWT or Judge0 values. Generate a private 32-byte key with `openssl rand -hex 32`, store it as `GITHUB_TOKEN_ENCRYPTION_KEY`, and do not commit it. Enter the GitHub App **client ID** and **client secret** as `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_CLIENT_SECRET`.
3. Use `GITHUB_APP_CALLBACK_URL=http://127.0.0.1:5050/api/connections/github/callback` locally. Make sure `FRONTEND_ORIGIN=http://127.0.0.1:3000` and `API_ORIGIN=http://127.0.0.1:5050`, then restart the backend. Log in to SolveEmber and open `/settings/connections`.
4. Click **Connect GitHub**, authorize the app, install it on the desired repository if GitHub asks, then load repositories and select a compatible LeetHub repository. If no repository appears, check the GitHub App installation's selected repository access.

## Production setup

Set the same four values as server-side secrets on the deployed backend, using a production HTTPS callback URL registered in the GitHub App. Keep `GITHUB_TOKEN_ENCRYPTION_KEY` stable across deployments and backend instances; changing it makes stored tokens undecryptable. Use a separate app registration for development and production if you want isolated grants. Ensure `FRONTEND_ORIGIN` is the production frontend origin. Apply the reviewed migration before enabling production credentials. Keep the client secret and encryption key out of Vercel/frontend variables and logs.

The database unique indexes enforce one GitHub identity per SolveEmber user and prevent the same GitHub identity being linked to two users. Selected repositories are keyed by stable GitHub repository ID and retain an installation ID, selection time, sync status and future last-sync time. No submission, progress or activity rows are changed. `github_oauth_states` should be purged periodically after expiry in a future maintenance job; expired rows cannot be used.

## Official references

- [GitHub App user access tokens and PKCE](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)
- [GitHub App permissions](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app)
- [User installations and repositories](https://docs.github.com/en/rest/apps/installations)
- [Revoking a GitHub App authorization](https://docs.github.com/en/rest/apps/oauth-applications)
- [Refreshing expiring user tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/refreshing-user-access-tokens)
