# LeetHub historical synchronization

Phase 9B.3 prepares synchronization and its database schema. Migration 12 is **not applied** and no imported records have been written. Until it is applied, the Connected Accounts page disables Sync now and the LeetCode dashboard tab shows a migration-pending state.

## Data source and interpretation

The service uses the connected user's GitHub App authorization and selected installation repository. It pages through repository commits on the default branch, requests details only for candidate `- LeetHub` solution commits, and requires a changed solution file in a numbered problem folder. README, topic-index and stats-only commits are excluded. It reads each problem README at most once per run for title and difficulty, and reads the root README once for topic tags. Runtime and memory are parsed only when present in the LeetHub commit message.

Each changed solution commit is a recorded activity event. The commit author timestamp is stored as an epoch and UTC timestamp; the dashboard groups the epoch into Asia/Kolkata calendar days. This is **not** a verified LeetCode acceptance timestamp, official submission count, acceptance rate or ranking. README difficulty and root topic tags reflect the repository's current metadata, which may differ from metadata at the historical commit date.

Repeated attempts remain separate activity rows keyed by commit SHA and problem; the unique-problem count deduplicates by external problem ID across selected repositories. An unchanged repeat sync stops at the previous head SHA and avoids commit-detail and README requests. If GitHub history was rewritten and the saved SHA is gone, a full re-scan remains idempotent.

## Read-only dry run of the selected public repository

On 2026-12-27, a temporary public Git clone of the repository selected in `github_selected_repositories` was inspected without GitHub API credentials or database writes:

| Measure | Result |
| --- | ---: |
| Repository commits | 429 |
| Recognized solution events | 119 |
| Unique external problems | 119 |
| Easy / Medium / Hard | 32 / 62 / 25 |
| Solution activity range (UTC) | 2026-07-15 06:54:13 to 2026-12-26 17:09:36 |
| Problems with topic tags | 112 |
| Events with runtime and memory | 119 |

The first REST sync is estimated at **246 read requests**: two installation/repository access checks, five commit-list pages, 119 commit-detail requests, one root README and 119 problem READMEs. Extra pages are needed for commits with more than 100 changed files; missing README files or rate limits may change the total. Later unchanged syncs need the access check and first commit-list page only. GitHub's [commit API](https://docs.github.com/en/rest/commits/commits) supports pagination; the service uses response rate-limit headers and stops on rate limits without automatic retries. See [GitHub's rate-limit guidance](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

## Prepared migration

`database/cpp_migration/migrations/12_leethub_history.sql` adds progress and cursor columns to `github_selected_repositories` and creates `external_problems` plus `external_solution_activity`. These tables remain separate from native `submissions` and `user_progress`. Foreign keys bind imported rows to a selected repository and SolveEmber user; removing the selection or connection cascades imported rows. Unique indexes make repeated synchronization idempotent. The schema also indexes owner/date lookups for the dashboard.

After review, manually back up and apply from the project root:

```sh
mysqldump -u root -p --single-transaction --routines --triggers codebench_cpp > codebench_cpp_before_leethub.sql
mysql -u root -p codebench_cpp < database/cpp_migration/migrations/12_leethub_history.sql
```

Do not run these commands until you intend to activate import. MySQL DDL does not roll back as an ordinary transaction, and running the migration twice will fail. If it stops midway, inspect `information_schema` before completing remaining statements or restore the backup. After application, verify tables and counts with read-only commands:

```sh
mysql -u root -p codebench_cpp -e "SHOW TABLES LIKE 'external_%'; SHOW COLUMNS FROM github_selected_repositories; SELECT COUNT(*) FROM external_problems; SELECT COUNT(*) FROM external_solution_activity;"
```

## Current controls and limits

Sync now is protected by the existing session and CSRF middleware. A database claim prevents concurrent jobs for the same selected repository across server instances; a 30-minute stale lease allows recovery after a crash. The page polls progress and shows imported counts, last sync time and a retry action after failure. The service processes up to 100 commit pages and 30 file pages per commit; larger histories require a future batching extension. There are no webhooks or automatic scheduled syncs in this phase. Token refresh still uses the existing connection service; its cross-instance refresh coordination remains a future improvement.
