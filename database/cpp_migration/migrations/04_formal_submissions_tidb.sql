-- TiDB variant of 04_formal_submissions.sql. Apply only instead of the MySQL version.
-- TiDB 8.5.3 cannot resolve a just-added column in an index in the same ALTER.
ALTER TABLE submissions
  ADD COLUMN idempotency_key CHAR(36) NULL,
  ADD COLUMN source_sha256 CHAR(64) NULL,
  ADD COLUMN evaluation_started_at DATETIME NULL,
  ADD COLUMN evaluation_finished_at DATETIME NULL;

ALTER TABLE submissions
  ADD CONSTRAINT uq_submission_user_key UNIQUE (user_id, idempotency_key);

ALTER TABLE submissions
  ADD INDEX idx_submission_stale (status, evaluation_started_at);
