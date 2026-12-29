import { Router } from 'express';
import { readSession, requireAuth } from '../middleware/auth.js';
import { detectiveService } from '../services/detective-service.js';

const identifierValid = value => /^\d{1,9}$/.test(value) ? Number(value) > 0 : /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const fail = (error, response) => { console.error('Detective query failed:', error.code ?? 'unknown'); response.status(503).json({ error: 'Concept analysis temporarily unavailable' }); };
export function createDetectiveRouter(service = detectiveService) {
  const router = Router();
  router.get('/graph', async (request, response) => {
    try { response.json({ data: await service.graph(readSession(request)?.user_id ?? null) }); } catch (error) { fail(error, response); }
  });
  router.get('/concepts', async (request, response) => {
    try { const graph = await service.graph(readSession(request)?.user_id ?? null); response.json({ data: graph.nodes, count: graph.node_count }); }
    catch (error) { fail(error, response); }
  });
  router.get('/concepts/:identifier', async (request, response) => {
    if (!identifierValid(request.params.identifier)) return response.status(400).json({ error: 'Invalid concept identifier' });
    try { const data = await service.detail(request.params.identifier, readSession(request)?.user_id ?? null);
      if (!data) return response.status(404).json({ error: 'Concept not found' });
      response.json({ data });
    } catch (error) { fail(error, response); }
  });
  router.get('/analysis', async (request, response) => {
    const target = request.query.target;
    if (target !== undefined && (typeof target !== 'string' || !identifierValid(target))) return response.status(400).json({ error: 'Invalid target concept' });
    try { const data = await service.analyze(target, readSession(request)?.user_id ?? null);
      if (!data) return response.status(404).json({ error: 'Concept not found' });
      response.json({ data });
    } catch (error) { fail(error, response); }
  });
  // Scores are calculated from current submissions on every read. This refresh endpoint makes no database writes.
  router.post('/recalculate', requireAuth, async (request, response) => {
    try { await service.graph(request.session.user_id); response.json({ message: 'Mastery metrics refreshed successfully.' }); }
    catch (error) { fail(error, response); }
  });
  return router;
}
