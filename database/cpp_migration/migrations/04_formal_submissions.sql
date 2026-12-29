-- Phase 7E: review and apply manually to codebench_cpp before enabling Submit.
-- Non-destructive: existing submissions receive NULL keys and remain unchanged.
ALTER TABLE submissions
  ADD COLUMN idempotency_key CHAR(36) NULL,
  ADD COLUMN source_sha256 CHAR(64) NULL,
  ADD COLUMN evaluation_started_at DATETIME NULL,
  ADD COLUMN evaluation_finished_at DATETIME NULL,
  ADD CONSTRAINT uq_submission_user_key UNIQUE (user_id, idempotency_key),
  ADD INDEX idx_submission_stale (status, evaluation_started_at);
