import { execute, withTransaction } from '../config/database.js';

export function createGithubStore(query = execute, transaction = withTransaction) {
  const rows = async (sql, params = []) => (await query(sql, params))[0];
  return {
    async addState({ hash, userId, jti, verifier, expires }) {
      await query('INSERT INTO github_oauth_states (state_hash,user_id,session_jti,verifier_encrypted,expires_at) VALUES (?,?,?,?,?)',
        [hash, userId, jti, verifier, expires]);
    },
    async consumeState(hash, userId, jti) {
      return transaction(async connection => {
        const [matches] = await connection.execute('SELECT user_id,session_jti,verifier_encrypted,expires_at FROM github_oauth_states WHERE state_hash=? FOR UPDATE', [hash]);
        const item = matches[0];
        if (!item || item.user_id !== userId || item.session_jti !== jti) return null;
        await connection.execute('DELETE FROM github_oauth_states WHERE state_hash=?', [hash]);
        return new Date(item.expires_at).getTime() > Date.now() ? item.verifier_encrypted : null;
      });
    },
    async saveConnection({ userId, githubId, login, encrypted, expires }) {
      return transaction(async connection => {
        const [identity] = await connection.execute('SELECT user_id FROM github_connections WHERE github_user_id=? FOR UPDATE', [githubId]);
        if (identity[0] && identity[0].user_id !== userId) return { conflict: true };
        const [mine] = await connection.execute('SELECT connection_id,github_user_id FROM github_connections WHERE user_id=? FOR UPDATE', [userId]);
        if (mine[0] && Number(mine[0].github_user_id) !== githubId) return { conflict: true };
        if (mine[0]) await connection.execute('UPDATE github_connections SET github_login=?,token_encrypted=?,token_expires_at=? WHERE user_id=?',
          [login, encrypted, expires, userId]);
        else await connection.execute('INSERT INTO github_connections (user_id,github_user_id,github_login,token_encrypted,token_expires_at) VALUES (?,?,?,?,?)',
          [userId, githubId, login, encrypted, expires]);
        return { conflict: false };
      });
    },
    async connection(userId) {
      return (await rows('SELECT connection_id,github_user_id,github_login,token_encrypted,token_expires_at,connected_at FROM github_connections WHERE user_id=?', [userId]))[0] ?? null;
    },
    async selected(userId) {
      return rows('SELECT r.github_repository_id AS id,r.installation_id,r.full_name,r.sync_status,r.last_synced_at FROM github_selected_repositories r JOIN github_connections c ON c.connection_id=r.connection_id WHERE c.user_id=? ORDER BY r.full_name', [userId]);
    },
    async selectedForSync(userId, repositoryId) {
      return (await rows('SELECT c.connection_id,r.github_repository_id AS id,r.installation_id,r.full_name,r.last_synced_sha FROM github_selected_repositories r JOIN github_connections c ON c.connection_id=r.connection_id WHERE c.user_id=? AND r.github_repository_id=?', [userId, repositoryId]))[0] ?? null;
    },
    async selectedDevelopmentForSync(userId, repositoryId) {
      return (await rows(`SELECT c.connection_id,c.github_user_id,c.github_login,r.github_repository_id AS id,
        r.installation_id,r.full_name,r.last_synced_sha FROM github_development_repositories r
        JOIN github_connections c ON c.connection_id=r.connection_id
        WHERE c.user_id=? AND r.github_repository_id=? AND r.is_selected=TRUE`, [userId, repositoryId]))[0] ?? null;
    },
    async updateToken(userId, encrypted, expires) {
      await query('UPDATE github_connections SET token_encrypted=?,token_expires_at=? WHERE user_id=?', [encrypted, expires, userId]);
    },
    async select(userId, repo) {
      return transaction(async connection => {
        const [owner] = await connection.execute('SELECT connection_id FROM github_connections WHERE user_id=? FOR UPDATE', [userId]);
        if (!owner[0]) return false;
        await connection.execute('INSERT INTO github_selected_repositories (connection_id,github_repository_id,installation_id,full_name) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE installation_id=VALUES(installation_id),full_name=VALUES(full_name)',
          [owner[0].connection_id, repo.id, repo.installation_id, repo.full_name]);
        await connection.execute('UPDATE github_connections SET installation_id=? WHERE connection_id=?', [repo.installation_id, owner[0].connection_id]);
        return true;
      });
    },
    async removeSelected(userId, repoId) {
      const [result] = await query('DELETE r FROM github_selected_repositories r JOIN github_connections c ON c.connection_id=r.connection_id WHERE c.user_id=? AND r.github_repository_id=?', [userId, repoId]);
      return result.affectedRows > 0;
    },
    async disconnect(userId) {
      const [result] = await query('DELETE FROM github_connections WHERE user_id=?', [userId]);
      return result.affectedRows > 0;
    },
  };
}

export const githubStore = createGithubStore();
