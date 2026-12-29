import { execute } from '../config/database.js';

export function createGithubDevelopmentStore(query = execute) {
  const rows = async (sql, params = []) => (await query(sql, params))[0];
  return {
    async ready() {
      const found = await rows("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('github_development_repositories','github_development_commits')");
      return found.length === 2;
    },
    async selected(userId) {
      return rows(`SELECT r.github_repository_id AS id,r.full_name,r.sync_status,r.sync_error,r.last_synced_sha,
        DATE_FORMAT(r.last_synced_at,'%Y-%m-%dT%H:%i:%sZ') AS last_synced_at,
        DATE_FORMAT(r.sync_started_at,'%Y-%m-%dT%H:%i:%sZ') AS sync_started_at
        FROM github_development_repositories r JOIN github_connections c ON c.connection_id=r.connection_id
        WHERE c.user_id=? AND r.is_selected=TRUE ORDER BY r.full_name`, [userId]);
    },
    async select(userId, repo) {
      const [result] = await query(`INSERT INTO github_development_repositories
        (connection_id,github_repository_id,installation_id,full_name)
        SELECT c.connection_id,?,?,? FROM github_connections c WHERE c.user_id=?
        ON DUPLICATE KEY UPDATE installation_id=VALUES(installation_id),full_name=VALUES(full_name),is_selected=TRUE`,
      [repo.id, repo.installation_id, repo.full_name, userId]);
      return result.affectedRows > 0;
    },
    async remove(userId, repoId) {
      const [result] = await query(`UPDATE github_development_repositories r
        JOIN github_connections c ON c.connection_id=r.connection_id
        SET r.is_selected=FALSE WHERE c.user_id=? AND r.github_repository_id=? AND r.is_selected=TRUE`, [userId, repoId]);
      return result.affectedRows > 0;
    },
    async claim(userId, repoId) {
      const [result] = await query(`UPDATE github_development_repositories r
        JOIN github_connections c ON c.connection_id=r.connection_id
        SET r.sync_status='running',r.sync_started_at=UTC_TIMESTAMP(6),r.sync_heartbeat_at=UTC_TIMESTAMP(6),r.sync_error=NULL
        WHERE c.user_id=? AND r.github_repository_id=? AND r.is_selected=TRUE AND
        (r.sync_status<>'running' OR r.sync_heartbeat_at<UTC_TIMESTAMP(6)-INTERVAL 30 MINUTE)`, [userId, repoId]);
      return result.affectedRows > 0;
    },
    async heartbeat(userId, repoId) {
      await query(`UPDATE github_development_repositories r JOIN github_connections c ON c.connection_id=r.connection_id
        SET r.sync_heartbeat_at=UTC_TIMESTAMP(6) WHERE c.user_id=? AND r.github_repository_id=? AND r.sync_status='running'`, [userId, repoId]);
    },
    async rename(userId, repoId, fullName) {
      await query(`UPDATE github_development_repositories r JOIN github_connections c ON c.connection_id=r.connection_id
        SET r.full_name=? WHERE c.user_id=? AND r.github_repository_id=? AND r.is_selected=TRUE`, [fullName, userId, repoId]);
    },
    async save(userId, selected, commit, isLeethub) {
      const subject = String(commit.commit?.message ?? '').split('\n')[0].slice(0, 255);
      const epoch = Date.parse(commit.commit?.author?.date ?? '');
      if (!Number.isFinite(epoch) || epoch < 0) return false;
      const [result] = await query(`INSERT INTO github_development_commits
        (connection_id,github_repository_id,commit_sha,user_id,authored_at_epoch,message_subject,is_leethub_solution)
        VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE commit_sha=commit_sha`,
      [selected.connection_id, selected.id, commit.sha, userId, Math.floor(epoch / 1000), subject, isLeethub ? 1 : 0]);
      return result.affectedRows === 1;
    },
    async finish(userId, repoId, head) {
      await query(`UPDATE github_development_repositories r JOIN github_connections c ON c.connection_id=r.connection_id
        SET r.sync_status='complete',r.last_synced_at=UTC_TIMESTAMP(6),
        r.last_synced_sha=COALESCE(?,r.last_synced_sha),r.sync_heartbeat_at=NULL,r.sync_error=NULL
        WHERE c.user_id=? AND r.github_repository_id=? AND r.sync_status='running'`, [head, userId, repoId]);
    },
    async fail(userId, repoId, message) {
      await query(`UPDATE github_development_repositories r JOIN github_connections c ON c.connection_id=r.connection_id
        SET r.sync_status='error',r.sync_error=?,r.sync_heartbeat_at=NULL
        WHERE c.user_id=? AND r.github_repository_id=? AND r.sync_status='running'`, [message.slice(0, 255), userId, repoId]);
    },
    async activity(userId) {
      return rows(`SELECT a.github_repository_id,a.commit_sha,a.authored_at_epoch,a.message_subject,a.is_leethub_solution,
        r.full_name FROM github_development_commits a JOIN github_development_repositories r
        ON r.connection_id=a.connection_id AND r.github_repository_id=a.github_repository_id
        JOIN github_connections c ON c.connection_id=r.connection_id
        WHERE c.user_id=? AND a.user_id=? AND r.is_selected=TRUE ORDER BY a.authored_at_epoch DESC`, [userId,userId]);
    },
  };
}

export const githubDevelopmentStore = createGithubDevelopmentStore();
