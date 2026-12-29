import { readSession } from '../middleware/auth.js';

const difficulties = new Set(['Easy', 'Medium', 'Hard']);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function optionalString(value, label, maxLength) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new Error(`Invalid ${label}`);
  }
  return value.trim();
}

function positiveInteger(value, label, max) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) throw new Error(`Invalid ${label}`);
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number > max) throw new Error(`Invalid ${label}`);
  return number;
}

function databaseFailure(error, response) {
  console.error('Problems query failed:', error.code ?? 'unknown');
  response.status(503).json({ error: 'Problems are temporarily unavailable' });
}

export function createProblemController(service) {
  return {
    async list(request, response) {
      let filters;
      try {
        const allowed = new Set(['topic', 'difficulty', 'search', 'page', 'limit']);
        if (Object.keys(request.query).some(key => !allowed.has(key))) throw new Error('Invalid query parameter');
        const topic = optionalString(request.query.topic, 'topic', 100);
        const difficulty = optionalString(request.query.difficulty, 'difficulty', 20);
        const search = optionalString(request.query.search, 'search', 200);
        if (difficulty && !difficulties.has(difficulty)) throw new Error('Invalid difficulty');
        if ((request.query.page === undefined) !== (request.query.limit === undefined)) throw new Error('page and limit are required together');
        const page = request.query.page === undefined ? undefined : positiveInteger(request.query.page, 'page', 100000);
        const limit = request.query.limit === undefined ? undefined : positiveInteger(request.query.limit, 'limit', 200);
        filters = { topic, difficulty, search, page, limit, userId: readSession(request)?.user_id ?? null };
      } catch (error) {
        response.status(400).json({ error: error.message });
        return;
      }
      try {
        response.json(await service.list(filters));
      } catch (error) {
        databaseFailure(error, response);
      }
    },

    async metadata(_request, response) {
      try {
        response.json({ data: await service.metadata() });
      } catch (error) {
        databaseFailure(error, response);
      }
    },

    async detail(request, response) {
      const identifier = request.params.id;
      const validId = /^[1-9]\d*$/.test(identifier) && Number.isSafeInteger(Number(identifier)) && Number(identifier) <= 2147483647;
      const validSlug = !/^\d+$/.test(identifier) && slugPattern.test(identifier) && identifier.length <= 200;
      if (!validId && !validSlug) {
        response.status(400).json({ error: 'Invalid problem identifier' });
        return;
      }
      try {
        const problem = await service.detail(identifier);
        if (!problem) {
          response.status(404).json({ error: 'Problem not found' });
          return;
        }
        response.json({ data: problem });
      } catch (error) {
        databaseFailure(error, response);
      }
    },
  };
}

