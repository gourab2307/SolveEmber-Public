-- Additive preparation only. Apply manually to codebench_cpp after a backup.
-- DDL is not transactional; inspect existing schema and do not repeat this file.
ALTER TABLE github_selected_repositories
  ADD COLUMN sync_started_at DATETIME(6) NULL,
  ADD COLUMN sync_heartbeat_at DATETIME(6) NULL,
  ADD COLUMN sync_processed INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN sync_total INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN sync_error VARCHAR(255) NULL,
  ADD COLUMN last_synced_sha CHAR(40) CHARACTER SET ascii COLLATE ascii_bin NULL;

CREATE TABLE external_problems (
  external_problem_record_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  connection_id BIGINT UNSIGNED NOT NULL,
  user_id INT NOT NULL,
  platform VARCHAR(20) NOT NULL,
  github_repository_id BIGINT UNSIGNED NOT NULL,
  external_problem_id INT UNSIGNED NOT NULL,
  external_slug VARCHAR(255) NOT NULL,
  title VARCHAR(255) NOT NULL,
  difficulty VARCHAR(16) NULL,
  topics_json JSON NULL,
  first_synced_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  last_synced_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (external_problem_record_id),
  UNIQUE KEY uq_external_problem_identity (connection_id,github_repository_id,platform,external_problem_id),
  UNIQUE KEY uq_external_problem_owner (external_problem_record_id,user_id),
  KEY idx_external_problem_user_platform (user_id,platform,difficulty),
  CONSTRAINT fk_external_problem_repository FOREIGN KEY (connection_id,github_repository_id)
    REFERENCES github_selected_repositories (connection_id,github_repository_id) ON DELETE CASCADE,
  CONSTRAINT fk_external_problem_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE external_solution_activity (
  activity_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  connection_id BIGINT UNSIGNED NOT NULL,
  user_id INT NOT NULL,
  platform VARCHAR(20) NOT NULL,
  github_repository_id BIGINT UNSIGNED NOT NULL,
  external_problem_record_id BIGINT UNSIGNED NOT NULL,
  language VARCHAR(32) NOT NULL,
  commit_sha CHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  original_activity_at DATETIME(6) NOT NULL,
  original_activity_epoch BIGINT UNSIGNED NOT NULL,
  runtime_ms DECIMAL(10,2) NULL,
  memory_mb DECIMAL(10,2) NULL,
  synchronized_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (activity_id),
  UNIQUE KEY uq_external_solution_attempt (connection_id,github_repository_id,commit_sha,external_problem_record_id),
  KEY idx_external_activity_user_date (user_id,platform,original_activity_epoch),
  KEY idx_external_activity_problem (external_problem_record_id),
  CONSTRAINT fk_external_activity_problem FOREIGN KEY (external_problem_record_id,user_id)
    REFERENCES external_problems (external_problem_record_id,user_id) ON DELETE CASCADE,
  CONSTRAINT fk_external_activity_repository FOREIGN KEY (connection_id,github_repository_id)
    REFERENCES github_selected_repositories (connection_id,github_repository_id) ON DELETE CASCADE
) ENGINE=InnoDB;
