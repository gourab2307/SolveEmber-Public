-- Apply only after 01_create_schema.sql. UTC windows; no existing records are changed.
CREATE TABLE execution_quota_lock (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY
) ENGINE=InnoDB;
INSERT INTO execution_quota_lock (id) VALUES (1);

CREATE TABLE execution_quota_windows (
  scope_kind VARCHAR(6) NOT NULL,
  scope_id INT UNSIGNED NOT NULL,
  window_kind VARCHAR(7) NOT NULL,
  window_start DATETIME NOT NULL,
  reserved_jobs INT UNSIGNED NOT NULL DEFAULT 0,
  attempted_jobs INT UNSIGNED NOT NULL DEFAULT 0,
  confirmed_jobs INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (scope_kind, scope_id, window_kind, window_start)
) ENGINE=InnoDB;

CREATE TABLE execution_quota_jobs (
  reservation_id CHAR(36) NOT NULL PRIMARY KEY,
  user_id INT NOT NULL,
  state VARCHAR(10) NOT NULL,
  minute_start DATETIME NOT NULL,
  day_start DATETIME NOT NULL,
  month_start DATETIME NOT NULL,
  reserved_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  attempted_at DATETIME(6) NULL,
  confirmed_at DATETIME(6) NULL,
  KEY idx_execution_quota_jobs_user_time (user_id, reserved_at),
  CONSTRAINT fk_execution_quota_jobs_user FOREIGN KEY (user_id) REFERENCES users (user_id)
) ENGINE=InnoDB;
