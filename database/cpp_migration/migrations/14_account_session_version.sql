-- Prepared only. Apply after implementing database-backed session-version checks
-- for every authenticated request, including optional-session public APIs.
USE codebench_cpp;
ALTER TABLE users ADD COLUMN session_version INT UNSIGNED NOT NULL DEFAULT 0;
