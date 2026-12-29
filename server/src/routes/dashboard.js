import { Router } from 'express';
import { dashboardService } from '../services/dashboard-service.js';
import { readSession, requireAuth } from '../middleware/auth.js';
import { leethubAnalyticsService } from '../services/leethub-analytics-service.js';

export function createDashboardRouter(service = dashboardService, leethub = leethubAnalyticsService) {
  const router = Router();
  const respond = async (userId, response) => {
    try {
      response.set('Cache-Control', 'no-store');
      response.json({ data: await service.stats(userId) });
    } catch (error) {
      console.error('Dashboard query failed:', error.code ?? 'unknown');
      response.status(503).json({ error: 'Dashboard temporarily unavailable' });
    }
  };
  router.get('/stats', (request, response) => respond(readSession(request)?.user_id ?? null, response));
  router.get('/progress', requireAuth, (request, response) => respond(request.session.user_id, response));
  router.get('/leetcode', requireAuth, async (request, response) => {
    try {
      response.set('Cache-Control', 'no-store');
      response.json({ data: await leethub.summary(request.session.user_id) });
    } catch (error) {
      console.error('LeetHub dashboard query failed:', error.code ?? 'unknown');
      response.status(503).json({ error: 'Imported activity is temporarily unavailable' });
    }
  });
  return router;
}
