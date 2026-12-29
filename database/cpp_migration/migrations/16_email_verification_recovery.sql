-- Prepared only. Apply to codebench_cpp after migration 14. No existing rows are changed.
USE codebench_cpp;
CREATE TABLE email_delivery_lock (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY
) ENGINE=InnoDB;
INSERT INTO email_delivery_lock (id) VALUES (1);

CREATE TABLE email_send_windows (
  scope_kind VARCHAR(8) NOT NULL,
  scope_hash CHAR(64) NOT NULL,
  day_utc DATE NOT NULL,
  reserved_sends INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (scope_kind, scope_hash, day_utc)
) ENGINE=InnoDB;

CREATE TABLE email_challenges (
  challenge_id CHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  purpose ENUM('registration','password_reset') NOT NULL,
  otp_hmac CHAR(64) NOT NULL,
  pending_name VARCHAR(100) NULL,
  pending_password_hash VARCHAR(255) NULL,
  user_id INT NULL,
  delivery_state ENUM('pending','sent','failed') NOT NULL DEFAULT 'pending',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME(6) NOT NULL,
  resend_after DATETIME(6) NOT NULL,
  consumed_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_email_challenge_purpose (email, purpose),
  KEY idx_email_challenge_cleanup (expires_at, consumed_at),
  KEY idx_email_challenge_user (user_id),
  CONSTRAINT fk_email_challenge_user FOREIGN KEY (user_id) REFERENCES users (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE password_reset_authorizations (
  authorization_hash CHAR(64) NOT NULL PRIMARY KEY,
  challenge_id CHAR(36) NOT NULL,
  user_id INT NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  consumed_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY idx_reset_auth_user (user_id, consumed_at),
  KEY idx_reset_auth_cleanup (expires_at, consumed_at),
  CONSTRAINT fk_reset_auth_user FOREIGN KEY (user_id) REFERENCES users (user_id)
) ENGINE=InnoDB;
