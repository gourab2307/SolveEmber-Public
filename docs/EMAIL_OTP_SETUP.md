# Email verification and recovery

Migration 16 is prepared and has **not** been applied. Until both `EMAIL_OTP_ENABLED=true` and the required tables exist, registration verification and password recovery return unavailable. Existing account login remains available. The old direct registration endpoint is closed so account creation cannot bypass verification.

## Configuration

Set `EMAIL_OTP_ENABLED=true`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, and a dedicated `OTP_HMAC_SECRET` of at least 32 random characters after applying migration 16. Generate a secret locally with `openssl rand -hex 32`. Keep it separate from `JWT_SECRET`. Optional `EMAIL_DAILY_GLOBAL_LIMIT=250` and `EMAIL_DAILY_PER_ADDRESS_LIMIT=10` apply to all OTP and notification sends. The budget uses UTC calendar days. Each attempted send reserves a slot before the Brevo POST, including uncertain failures; there is no automatic retry. OTPs expire after five minutes, allow five incorrect guesses per code, and have a 60-second resend cooldown.

## Migration

Run from the project root. Substitute the local MySQL binary and connection options as appropriate. The commands below prompt for the root password; no secret appears on the command line.

```sh
mysqldump -u root -p --single-transaction --routines --triggers codebench_cpp > codebench_cpp_before_16.sql
mysql -u root -p codebench_cpp < database/cpp_migration/migrations/16_email_verification_recovery.sql
mysql -u root -p codebench_cpp -e "SHOW TABLES LIKE 'email_%'; SHOW TABLES LIKE 'password_reset_authorizations'; SELECT COUNT(*) AS lock_rows FROM email_delivery_lock; SHOW CREATE TABLE email_challenges; SHOW CREATE TABLE password_reset_authorizations; SELECT COUNT(*) AS users FROM users;"
```

Apply only once. If DDL fails partway, inspect `SHOW TABLES` and `SHOW CREATE TABLE`, then restore the backup into a clean database before retrying. MySQL DDL does not roll back as one transaction. Expired challenges, reset authorizations, and old budget windows can be removed using the service's `cleanup()` in a scheduled maintenance job after deployment; no cleanup runs automatically during development.

Password reset codes and authorizations are purpose-bound and stored as keyed HMACs. Pending registration passwords are stored only as bcrypt hashes. Successful reset increments `session_version`, invalidating previous sessions. Password change notification failure does not reverse a completed password update.
