-- Apply only to codebench_cpp after a backup. This migration is not applied by the app.
CREATE TABLE github_connections (
  connection_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  github_user_id BIGINT UNSIGNED NOT NULL,
  github_login VARCHAR(255) NOT NULL,
  token_encrypted TEXT NOT NULL,
  token_expires_at DATETIME(6) NOT NULL,
  installation_id BIGINT UNSIGNED NULL,
  connected_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (connection_id),
  UNIQUE KEY uq_github_connection_user (user_id),
  UNIQUE KEY uq_github_connection_identity (github_user_id),
  KEY idx_github_connection_installation (installation_id),
  CONSTRAINT fk_github_connection_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE github_selected_repositories (
  connection_id BIGINT UNSIGNED NOT NULL,
  github_repository_id BIGINT UNSIGNED NOT NULL,
  installation_id BIGINT UNSIGNED NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  selected_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  sync_status VARCHAR(32) NOT NULL DEFAULT 'not_started',
  last_synced_at DATETIME(6) NULL,
  PRIMARY KEY (connection_id, github_repository_id),
  KEY idx_github_selected_repository (github_repository_id),
  CONSTRAINT fk_github_selected_connection FOREIGN KEY (connection_id) REFERENCES github_connections(connection_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE github_oauth_states (
  state_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id INT NOT NULL,
  session_jti CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  verifier_encrypted TEXT NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (state_hash),
  KEY idx_github_state_expiry (expires_at),
  CONSTRAINT fk_github_state_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;
