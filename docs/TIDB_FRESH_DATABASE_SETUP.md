# Fresh TiDB Cloud Starter database preparation

The 200-problem catalog and case expansion manifests referenced below are private judge data and are not included in a public source release. This procedure is for authorized maintainers with those files. For a disposable public local setup, use `database/public_sample/seed.sql` after the base schema instead.

Preparation only. This guide does not authorize applying migrations or moving local user data. Choose a **MySQL-compatible** Starter instance. Keep database credentials in server-side environment configuration and use the exact TiDB host, port, and prefixed username from its Connect dialog. Set `DB_NAME=codebench_cpp`, `DB_SSL=true`, and optionally `DB_SSL_CA_PATH` to a trusted CA file. The shared Node connection builder verifies the server certificate for the seed, correction, oracle, expansion, and runtime paths. Local MySQL remains plaintext when `DB_SSL=false`.

## Empty production setup order

Before creating tables, confirm the instance uses pessimistic transactions, foreign-key checks are ON, and `tidb_enable_check_constraint` is ON. TiDB documents CHECK enforcement as disabled by default; enable it through the supported cluster setting with sufficient privileges, or stop until the schema's CHECK behavior has been validated. Do not assume that successful DDL proves enforcement.

1. In a new empty database named `codebench_cpp`, apply `database/cpp_migration/01_create_schema.sql` using a TLS-verified MySQL client. Confirm exactly 13 tables. Do not import a local full-database dump.
2. Run `node server/scripts/seed-question-bank.js --check` (offline), then from `server/` run `node scripts/seed-question-bank.js --apply`. The seeder checks for **exactly 13 tables**, so run it before migrations 11–16. It seeds only `problems`, `test_cases`, `patterns`, `concepts`, `concept_prerequisites`, `problem_patterns`, and `problem_concepts`. It must produce 200 problems and the corrected 421-case baseline.
3. On TiDB, apply `04_formal_submissions_tidb.sql` **instead of** the MySQL `04_formal_submissions.sql`, then `05_cpp_submission_language_default.sql`. TiDB 8.5.3 requires the new columns to exist before the indexes referencing them are added. The corrections in `05_problem_contract_corrections.json` and `06_oracle_cases.json` are already present in the current 421-case source files; do not reapply those data migrations.
4. From `server/`, run `node scripts/migrate-expanded-test-cases-v1.js --check`, then, after reviewing its 561 pending additions, `node scripts/migrate-expanded-test-cases-v1.js --apply`. Manifests 07–10 expand the catalog to 982 cases. Run `--check` again to confirm zero pending additions. TiDB does not implement `START TRANSACTION READ ONLY`, so the check uses a normal transaction containing only SELECT statements and rolls it back; MySQL retains its read-only transaction.
5. Apply SQL migrations 11, 12, 13, 14, 15, and 16 in order. The lock rows from 15 and 16 are required, while all user-linked records remain empty. Keep OAuth, execution, and OTP features disabled until their own readiness checks pass.

The Node scripts require `DB_NAME=codebench_cpp` and use the existing database settings. The MySQL CLI connection used for SQL migrations must also verify TLS, for example `mysql --ssl-mode=VERIFY_IDENTITY -h <TiDB-host> -P <TiDB-port> -u '<TiDB-prefixed-user>' -p codebench_cpp < <migration-file>`. Use the provider's CA instructions when system trust is insufficient. Do not place passwords in command arguments or shell history.

## Read-only verification queries

```sql
SELECT 'problems' AS item, COUNT(*) AS rows_found FROM problems
UNION ALL SELECT 'test_cases', COUNT(*) FROM test_cases
UNION ALL SELECT 'patterns', COUNT(*) FROM patterns
UNION ALL SELECT 'concepts', COUNT(*) FROM concepts
UNION ALL SELECT 'problem_patterns', COUNT(*) FROM problem_patterns
UNION ALL SELECT 'problem_concepts', COUNT(*) FROM problem_concepts
UNION ALL SELECT 'concept_prerequisites', COUNT(*) FROM concept_prerequisites;
-- Expected: 200, 982, 50, 36, 347, 384, 40, respectively.
SELECT is_sample, COUNT(*) FROM test_cases GROUP BY is_sample;
-- Expected: 204 public and 778 hidden.
SELECT table_name, constraint_name, referenced_table_name, delete_rule
FROM information_schema.referential_constraints
WHERE constraint_schema = 'codebench_cpp' ORDER BY table_name, constraint_name;
SHOW VARIABLES LIKE 'foreign_key_checks';
SHOW VARIABLES LIKE 'tidb_txn_mode';
SHOW VARIABLES LIKE 'tidb_enable_check_constraint';
SELECT constraint_name, check_clause FROM information_schema.check_constraints
WHERE constraint_schema = 'codebench_cpp';
SELECT 'users' AS item, COUNT(*) AS rows_found FROM users
UNION ALL SELECT 'submissions', COUNT(*) FROM submissions
UNION ALL SELECT 'submission_results', COUNT(*) FROM submission_results
UNION ALL SELECT 'submission_audit', COUNT(*) FROM submission_audit
UNION ALL SELECT 'user_progress', COUNT(*) FROM user_progress
UNION ALL SELECT 'user_concept_mastery', COUNT(*) FROM user_concept_mastery
UNION ALL SELECT 'github_connections', COUNT(*) FROM github_connections
UNION ALL SELECT 'github_selected_repositories', COUNT(*) FROM github_selected_repositories
UNION ALL SELECT 'github_oauth_states', COUNT(*) FROM github_oauth_states
UNION ALL SELECT 'external_problems', COUNT(*) FROM external_problems
UNION ALL SELECT 'external_solution_activity', COUNT(*) FROM external_solution_activity
UNION ALL SELECT 'github_development_repositories', COUNT(*) FROM github_development_repositories
UNION ALL SELECT 'github_development_commits', COUNT(*) FROM github_development_commits
UNION ALL SELECT 'email_challenges', COUNT(*) FROM email_challenges
UNION ALL SELECT 'password_reset_authorizations', COUNT(*) FROM password_reset_authorizations
UNION ALL SELECT 'email_send_windows', COUNT(*) FROM email_send_windows
UNION ALL SELECT 'execution_quota_jobs', COUNT(*) FROM execution_quota_jobs
UNION ALL SELECT 'execution_quota_windows', COUNT(*) FROM execution_quota_windows;
-- Every personal/activity count must be zero.
SELECT (SELECT COUNT(*) FROM execution_quota_lock) AS quota_lock_rows,
       (SELECT COUNT(*) FROM email_delivery_lock) AS email_lock_rows;
-- Both lock counts must be one.
```

Metadata and variables alone cannot prove CHECK enforcement or lock contention. Before deployment, use a **disposable TiDB database** for negative CHECK inserts and a two-session locking test: session A runs `BEGIN PESSIMISTIC; SELECT id FROM execution_quota_lock WHERE id=1 FOR UPDATE;`, session B runs the same query with `FOR UPDATE NOWAIT` and should receive lock error 3572; roll back both sessions. Confirm invalid CHECK data is rejected. Do not run these probes against the production catalog. TiDB defaults `tidb_enable_check_constraint` to OFF; enable and verify it if the application relies on those constraints.

The runtime retires connections at checkout or release after `DB_CONNECTION_MAX_AGE_MS` (default 300000). Active queries and transactions keep their socket until completion. TiDB may also close connections independently; failed operations should surface as errors and be handled at the request boundary. Avoid automatically repeating uncertain writes or provider submission creation.
