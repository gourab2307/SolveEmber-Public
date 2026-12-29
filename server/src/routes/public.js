import { Router } from 'express';
import { execute } from '../config/database.js';

export function createPublicRouter(query = execute) {
  const router = Router();
  router.get('/stats', async (_request, response) => {
    try {
      const [rows] = await query(`SELECT
        (SELECT COUNT(*) FROM problems) AS problems,
        (SELECT COUNT(*) FROM patterns WHERE is_active = 1) AS patterns,
        (SELECT COUNT(*) FROM concepts) AS concepts,
        (SELECT COUNT(*) FROM test_cases) AS test_cases`);
      const row = rows[0];
      if (!row) throw new Error('Missing aggregate row');
      response.set('Cache-Control', 'public, max-age=60');
      response.json({ data: { problems: Number(row.problems), patterns: Number(row.patterns),
        concepts: Number(row.concepts), test_cases: Number(row.test_cases) } });
    } catch (error) {
      console.error('Public statistics query failed:', error.code ?? 'unknown');
      response.status(503).json({ error: 'Platform statistics are temporarily unavailable.' });
    }
  });
  return router;
}
