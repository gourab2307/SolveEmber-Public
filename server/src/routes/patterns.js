import { Router } from 'express';
import { readSession } from '../middleware/auth.js';
import { patternService } from '../services/pattern-service.js';

const identifierValid = value => /^\d{1,9}$/.test(value) ? Number(value) > 0 : /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const textParam = value => value === undefined || (typeof value === 'string' && value.trim().length <= 100);
const fail = (error, response) => { console.error('Pattern query failed:', error.code ?? 'unknown'); response.status(503).json({ error: 'Patterns temporarily unavailable' }); };
export function createPatternRouter(service = patternService) {
  const router = Router();
  router.get('/', async (request, response) => {
    if (!textParam(request.query.category) || !textParam(request.query.search)) return response.status(400).json({ error: 'Invalid pattern filters' });
    try {
      const data = await service.list({ category: request.query.category?.trim(), search: request.query.search?.trim(), userId: readSession(request)?.user_id ?? null });
      response.json({ data, count: data.length, catalog: await service.summary() });
    } catch (error) { fail(error, response); }
  });
  router.get('/categories', async (_request, response) => {
    try { response.json({ data: await service.categories() }); } catch (error) { fail(error, response); }
  });
  router.get('/:identifier', async (request, response) => {
    if (!identifierValid(request.params.identifier) || !textParam(request.query.difficulty) || !textParam(request.query.search) ||
      (request.query.difficulty && !['Easy','Medium','Hard'].includes(request.query.difficulty))) return response.status(400).json({ error: 'Invalid pattern request' });
    try {
      const data = await service.detail(request.params.identifier, { difficulty: request.query.difficulty, search: request.query.search?.trim(), userId: readSession(request)?.user_id ?? null });
      if (!data) return response.status(404).json({ error: 'Pattern not found' });
      response.json({ data });
    } catch (error) { fail(error, response); }
  });
  return router;
}
