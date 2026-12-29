import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import { config } from '../config/env.js';
import { githubConnectionService, ConnectionError } from '../services/github-connection-service.js';
import { leethubSyncService } from '../services/leethub-sync-service.js';

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many GitHub connection requests. Please try again later.' } });
const safe = handler => async (request, response) => {
  try { await handler(request, response); }
  catch (error) {
    if (error instanceof ConnectionError) return response.status(error.status).json({ error: error.message });
    if (error.status === 401) return response.status(401).json({ error: 'GitHub access expired. Reconnect your account.' });
    if (error.status === 403 || error.status === 429) return response.status(503).json({ error: 'GitHub access is temporarily unavailable. Please try again later.' });
    if (error.code === 'ER_NO_SUCH_TABLE') return response.status(503).json({ error: 'GitHub connection storage is not ready.' });
    console.error('GitHub connection failed:', error.code ?? error.status ?? 'unknown');
    return response.status(503).json({ error: 'GitHub connection is temporarily unavailable.' });
  }
};

export function createConnectionsRouter(service = githubConnectionService, sync = leethubSyncService) {
  const router = Router();
  router.use(requireAuth);
  router.get('/github', safe(async (request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ data: await service.status(request.session.user_id) });
  }));
  router.get('/github/sync', safe(async (request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ data: await sync.status(request.session.user_id) });
  }));
  router.post('/github/sync/auto', limiter, safe(async (request, response) => {
    response.set('Cache-Control', 'no-store');
    response.status(202).json({ data: await sync.startDue(request.session.user_id) });
  }));
  router.post('/github/sync/:id', limiter, safe(async (request, response) => {
    const result = await sync.start(request.session.user_id, request.params.id);
    response.status(202).json({ data: result });
  }));
  router.post('/github/start', limiter, safe(async (request, response) => {
    const authorization_url = await service.start(request.session.user_id, request.session.jti);
    response.set('Cache-Control', 'no-store');
    response.json({ data: { authorization_url } });
  }));
  router.get('/github/callback', limiter, safe(async (request, response) => {
    const result = await service.callback(request.session.user_id, request.session.jti, request.query);
    const url = new URL('/settings/connections', config.frontendOrigin);
    url.searchParams.set('github', result.denied ? 'denied' : 'connected');
    response.set('Cache-Control', 'no-store');
    response.redirect(303, url.toString());
  }));
  router.get('/github/repositories', safe(async (request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ data: await service.repositories(request.session.user_id) });
  }));
  router.post('/github/repositories', limiter, safe(async (request, response) => {
    const selected = await service.select(request.session.user_id, request.body?.repository_id);
    response.status(201).json({ data: selected });
  }));
  router.delete('/github/repositories/:id', limiter, safe(async (request, response) => {
    const removed = await service.removeSelected(request.session.user_id, request.params.id);
    response.json({ data: { removed } });
  }));
  router.delete('/github', limiter, safe(async (request, response) => {
    const disconnected = await service.disconnect(request.session.user_id);
    response.json({ data: { disconnected } });
  }));
  return router;
}
