import bcrypt from 'bcryptjs';
import { execute } from '../config/database.js';

const publicColumns = 'user_id, name, email, auth_provider, account_status, created_at';

export function createAuthService(query = execute) {
  return {
    async register({ name, email, password }) {
      const [existing] = await query('SELECT user_id FROM users WHERE email = ?', [email]);
      if (existing.length) return { conflict: true };
      const passwordHash = await bcrypt.hash(password, 12);
      const [result] = await query(
        "INSERT INTO users (name, email, password_hash, auth_provider, account_status) VALUES (?, ?, ?, 'local', 'active')",
        [name, email, passwordHash]);
      const [rows] = await query(`SELECT ${publicColumns}, session_version FROM users WHERE user_id = ?`, [result.insertId]);
      return { user: rows[0] };
    },

    async login({ email, password }) {
      const [rows] = await query(
        `SELECT ${publicColumns}, password_hash, session_version FROM users WHERE email = ?`, [email]);
      const account = rows[0];
      if (!account || account.account_status !== 'active' ||
          !account.password_hash.startsWith('$2') ||
          !await bcrypt.compare(password, account.password_hash)) return null;
      const { password_hash: _hash, ...user } = account;
      return user;
    },

    async profile(userId) {
      const [rows] = await query(`SELECT ${publicColumns} FROM users WHERE user_id = ? AND account_status = 'active'`, [userId]);
      return rows[0] ?? null;
    },

    async sessionVersion(userId) {
      const [rows] = await query("SELECT session_version FROM users WHERE user_id = ? AND account_status = 'active'", [userId]);
      return rows[0] ? Number(rows[0].session_version) : null;
    },

    async changePassword(userId, currentPassword, newPassword, expectedVersion) {
      const [rows] = await query(`SELECT ${publicColumns}, password_hash, session_version FROM users WHERE user_id = ? AND auth_provider = 'local' AND account_status = 'active'`, [userId]);
      const account = rows[0];
      if (!account || Number(account.session_version) !== expectedVersion) return { conflict: true };
      if (!account.password_hash?.startsWith('$2') || !await bcrypt.compare(currentPassword, account.password_hash)) return { invalidCurrent: true };
      if (await bcrypt.compare(newPassword, account.password_hash)) return { unchanged: true };
      const hash = await bcrypt.hash(newPassword, 12);
      const [result] = await query("UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE user_id = ? AND session_version = ? AND password_hash = ? AND auth_provider = 'local' AND account_status = 'active'", [hash, userId, expectedVersion, account.password_hash]);
      if (result.affectedRows !== 1) return { conflict: true };
      const { password_hash: _hash, ...user } = account;
      return { user: { ...user, session_version: expectedVersion + 1 } };
    },

    async updateName(userId, name) {
      await query("UPDATE users SET name = ? WHERE user_id = ? AND account_status = 'active'", [name, userId]);
      const [rows] = await query(`SELECT ${publicColumns} FROM users WHERE user_id = ? AND account_status = 'active'`, [userId]);
      return rows[0] ?? null;
    },
  };
}

export const authService = createAuthService();
