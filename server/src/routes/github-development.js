import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import { githubDevelopmentService } from '../services/github-development-service.js';
import { githubContributionService } from '../services/github-contribution-service.js';
import { ConnectionError } from '../services/github-connection-service.js';

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: 'draft-8', legacyHeaders: false });
const safe = handler => async (request, response) => {
  try { await handler(request, response); }
  catch (error) {
    if (error instanceof ConnectionError) return response.status(error.status).json({ error: error.message });
    if (error.status === 401) return response.status(401).json({ error: 'GitHub authorization expired. Reconnect your account.' });
    if (error.status === 403) return response.status(403).json({ error: 'GitHub contribution calendar is unavailable for this authorization.' });
    if (error.status === 429 || error.rateLimited || error.rateLimitRemaining === '0') {
      if (error.retryAfter) response.set('Retry-After', error.retryAfter);
      return response.status(503).json({ error: 'GitHub rate limit reached. Please try later.' });
    }
    console.error('Development activity request failed:', error.status ?? error.code ?? 'unknown');
    response.status(503).json({ error: 'Development activity is temporarily unavailable.' });
  }
};

export function createGithubDevelopmentRouter(service = githubDevelopmentService, contributions = githubContributionService) {
  const router = Router();
  router.use(requireAuth);
  router.get('/status', safe(async (request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ data: await service.status(request.session.user_id) });
  }));
  router.get('/summary', safe(async (request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ data: await service.summary(request.session.user_id) });
  }));
  const year = request => request.query.year == null ? null : Number(request.query.year);
  router.get('/calendar', safe(async (request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ data: await contributions.calendar(request.session.user_id, year(request)) });
  }));
  router.post('/calendar/refresh', limiter, safe(async (request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ data: await contributions.calendar(request.session.user_id, year(request), true) });
  }));
  router.post('/repositories', limiter, safe(async (request, response) => {
    response.status(201).json({ data: await service.select(request.session.user_id, request.body?.repository_id) });
  }));
  router.delete('/repositories/:id', limiter, safe(async (request, response) => {
    response.json({ data: await service.remove(request.session.user_id, request.params.id) });
  }));
  router.post('/sync/:id', limiter, safe(async (request, response) => {
    response.status(202).json({ data: await service.start(request.session.user_id, request.params.id) });
  }));
  return router;
}
