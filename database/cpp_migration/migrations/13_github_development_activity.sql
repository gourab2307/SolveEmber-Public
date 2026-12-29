-- Apply to codebench_cpp only after a backup. Existing LeetHub selections remain unchanged.
CREATE TABLE github_development_repositories (
  connection_id BIGINT UNSIGNED NOT NULL,
  github_repository_id BIGINT UNSIGNED NOT NULL,
  installation_id BIGINT UNSIGNED NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  selected_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  is_selected BOOLEAN NOT NULL DEFAULT TRUE,
  sync_status VARCHAR(32) NOT NULL DEFAULT 'not_started',
  sync_started_at DATETIME(6) NULL,
  sync_heartbeat_at DATETIME(6) NULL,
  sync_error VARCHAR(255) NULL,
  last_synced_at DATETIME(6) NULL,
  last_synced_sha CHAR(40) CHARACTER SET ascii COLLATE ascii_bin NULL,
  PRIMARY KEY (connection_id,github_repository_id),
  KEY idx_github_dev_repository (github_repository_id),
  CONSTRAINT fk_github_dev_connection FOREIGN KEY (connection_id)
    REFERENCES github_connections(connection_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE github_development_commits (
  connection_id BIGINT UNSIGNED NOT NULL,
  github_repository_id BIGINT UNSIGNED NOT NULL,
  commit_sha CHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id INT NOT NULL,
  authored_at_epoch BIGINT UNSIGNED NOT NULL,
  message_subject VARCHAR(255) NOT NULL,
  is_leethub_solution BOOLEAN NOT NULL DEFAULT FALSE,
  imported_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (connection_id,github_repository_id,commit_sha),
  KEY idx_github_dev_user_date (user_id,authored_at_epoch),
  CONSTRAINT fk_github_dev_commit_repository FOREIGN KEY (connection_id,github_repository_id)
    REFERENCES github_development_repositories(connection_id,github_repository_id) ON DELETE CASCADE,
  CONSTRAINT fk_github_dev_commit_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;
