import { Router } from 'express';

export function createHealthRouter(checkDatabase, executionSettings = { enabled: false }, quotaCheck = async () => false) {
  const healthRouter = Router();

  healthRouter.get('/', (_request, response) => {
    response.status(200).json({ success: true, message: 'CodeBench API is running' });
  });

  healthRouter.get('/db', async (_request, response) => {
    try {
      if (!await checkDatabase()) throw new Error('Database check failed');
      response.status(200).json({ success: true, message: 'MySQL connected successfully' });
    } catch (error) {
      console.error('Database health check failed:', error.code ?? 'unavailable');
      response.status(503).json({ success: false, message: 'Database unavailable' });
    }
  });

  healthRouter.get('/ready', async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    let databaseReady = false;
    let quotaReady = false;
    try { databaseReady = await checkDatabase(); } catch (error) { console.error('Readiness database check failed:', error.code ?? 'unavailable'); }
    if (executionSettings.enabled && executionSettings.provider === 'onlinecompiler') {
      try { quotaReady = await quotaCheck(); } catch (error) { console.error('Readiness quota check failed:', error.code ?? 'unavailable'); }
    }
    const quotaRequired = executionSettings.enabled && executionSettings.provider === 'onlinecompiler';
    const ready = databaseReady && (!quotaRequired || quotaReady);
    response.status(ready ? 200 : 503).json({ ready, checks: {
      application: 'healthy', database: databaseReady ? 'ready' : 'unavailable',
      execution: executionSettings.enabled ? 'configured' : 'disabled',
      quota: quotaRequired ? (quotaReady ? 'ready' : 'unavailable') : 'not_required',
    } });
  });

  return healthRouter;
}
