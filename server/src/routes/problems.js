import { Router } from 'express';
import { createProblemController } from '../controllers/problem-controller.js';

export function createProblemRouter(service) {
  const router = Router();
  const controller = createProblemController(service);
  router.get('/', controller.list);
  router.get('/metadata', controller.metadata);
  router.get('/:id', controller.detail);
  return router;
}
