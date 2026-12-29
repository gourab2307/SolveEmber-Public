import { execute, withTransaction } from '../config/database.js';

export function createLeethubSyncStore(query = execute, transaction = withTransaction) {
  const rows = async (sql, params = []) => (await query(sql, params))[0];
  return {
    async ready() {
      const found = await rows("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('external_problems','external_solution_activity')");
      const columns = await rows("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='github_selected_repositories' AND COLUMN_NAME IN ('sync_started_at','sync_heartbeat_at','sync_processed','sync_total','sync_error','last_synced_sha')");
      return found.length === 2 && columns.length === 6;
    },
    async statuses(userId) {
      return rows(`SELECT r.github_repository_id AS id,r.full_name,r.sync_status,
        DATE_FORMAT(r.sync_started_at,'%Y-%m-%dT%H:%i:%sZ') AS sync_started_at,r.sync_processed,r.sync_total,
        r.sync_error,DATE_FORMAT(r.last_synced_at,'%Y-%m-%dT%H:%i:%sZ') AS last_synced_at,r.last_synced_sha,
        (SELECT COUNT(*) FROM external_problems p WHERE p.connection_id=r.connection_id AND p.github_repository_id=r.github_repository_id) AS imported_problems,
        (SELECT COUNT(*) FROM external_solution_activity a WHERE a.connection_id=r.connection_id AND a.github_repository_id=r.github_repository_id) AS imported_attempts
        FROM github_selected_repositories r JOIN github_connections c ON c.connection_id=r.connection_id
        WHERE c.user_id=? ORDER BY r.full_name`, [userId]);
    },
    async claim(userId, repositoryId) {
      const [result] = await query(`UPDATE github_selected_repositories r JOIN github_connections c ON c.connection_id=r.connection_id
        SET r.sync_status='running',r.sync_started_at=UTC_TIMESTAMP(6),r.sync_heartbeat_at=UTC_TIMESTAMP(6),
        r.sync_processed=0,r.sync_total=0,r.sync_error=NULL
        WHERE c.user_id=? AND r.github_repository_id=? AND (r.sync_status<>'running' OR r.sync_heartbeat_at < UTC_TIMESTAMP(6)-INTERVAL 30 MINUTE)`, [userId, repositoryId]);
      return result.affectedRows > 0;
    },
    async progress(userId, repositoryId, processed, total) {
      await query(`UPDATE github_selected_repositories r JOIN github_connections c ON c.connection_id=r.connection_id
        SET r.sync_processed=?,r.sync_total=?,r.sync_heartbeat_at=UTC_TIMESTAMP(6)
        WHERE c.user_id=? AND r.github_repository_id=? AND r.sync_status='running'`, [processed, total, userId, repositoryId]);
    },
    async finish(userId, repositoryId, headSha, processed, total) {
      await query(`UPDATE github_selected_repositories r JOIN github_connections c ON c.connection_id=r.connection_id
        SET r.sync_status='complete',r.sync_processed=?,r.sync_total=?,r.sync_error=NULL,
        r.last_synced_at=UTC_TIMESTAMP(6),r.last_synced_sha=COALESCE(?,r.last_synced_sha),r.sync_heartbeat_at=NULL
        WHERE c.user_id=? AND r.github_repository_id=? AND r.sync_status='running'`, [processed, total, headSha, userId, repositoryId]);
    },
    async fail(userId, repositoryId, message) {
      await query(`UPDATE github_selected_repositories r JOIN github_connections c ON c.connection_id=r.connection_id
        SET r.sync_status='error',r.sync_error=?,r.sync_heartbeat_at=NULL
        WHERE c.user_id=? AND r.github_repository_id=? AND r.sync_status='running'`, [message.slice(0, 255), userId, repositoryId]);
    },
    async saveEvent(userId, selected, event, metadata) {
      return transaction(async connection => {
        const { connection_id, id: repositoryId } = selected;
        await connection.execute(`INSERT INTO external_problems
          (connection_id,user_id,platform,github_repository_id,external_problem_id,external_slug,title,difficulty,topics_json)
          VALUES (?,?,'leetcode',?,?,?,?,?,?)
          ON DUPLICATE KEY UPDATE external_slug=VALUES(external_slug),title=VALUES(title),
          difficulty=COALESCE(VALUES(difficulty),difficulty),topics_json=COALESCE(VALUES(topics_json),topics_json)`,
        [connection_id, userId, repositoryId, event.external_problem_id, event.slug,
          metadata.title, metadata.difficulty, JSON.stringify(metadata.topics)]);
        const [problems] = await connection.execute(`SELECT external_problem_record_id FROM external_problems
          WHERE connection_id=? AND github_repository_id=? AND platform='leetcode' AND external_problem_id=?`,
        [connection_id, repositoryId, event.external_problem_id]);
        const [inserted] = await connection.execute(`INSERT INTO external_solution_activity
          (connection_id,user_id,platform,github_repository_id,external_problem_record_id,language,commit_sha,
          original_activity_at,original_activity_epoch,runtime_ms,memory_mb)
          VALUES (?,?,'leetcode',?,?,?,?,?,?,?,?)
          ON DUPLICATE KEY UPDATE activity_id=activity_id`,
        [connection_id, userId, repositoryId, problems[0].external_problem_record_id, event.language,
          event.commit_sha, event.original_activity_at.slice(0, 23).replace('T', ' '), event.original_activity_epoch,
          event.runtime_ms, event.memory_mb]);
        return inserted.affectedRows === 1;
      });
    },
  };
}

export const leethubSyncStore = createLeethubSyncStore();
