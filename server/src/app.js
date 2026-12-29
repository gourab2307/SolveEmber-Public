import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config/env.js';
import { createHealthRouter } from './routes/health.js';
import { checkDatabase } from './config/database.js';
import { problemService } from './services/problem-service.js';
import { createProblemRouter } from './routes/problems.js';
import { createAuthRouter } from './routes/auth.js';
import { authService } from './services/auth-service.js';
import { emailOtpService } from './services/email-otp-service.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createPatternRouter } from './routes/patterns.js';
import { createDetectiveRouter } from './routes/detective.js';
import { createSubmissionRouter } from './routes/submissions.js';
import { createPublicRouter } from './routes/public.js';
import { createConnectionsRouter } from './routes/connections.js';
import { createGithubDevelopmentRouter } from './routes/github-development.js';
import { csrfProtection, sessionVersionProtection } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { executionConfig } from './judge/execution-config.js';
import { executionQuota } from './judge/execution-quota.js';

const frontendDist = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));

export function createApp({ databaseCheck = checkDatabase, quotaCheck = () => executionQuota.ready(), executionSettings = executionConfig, problems = problemService, auth = authService, emailOtp = emailOtpService, sessionVersionLookup = userId => auth.sessionVersion(userId), dashboard, patterns, detective, submissions, publicStats, connections, leethubSync, leethubAnalytics, development, contributions, serveFrontend = config.nodeEnv === 'production', frontendDirectory = frontendDist } = {}) {
  const app = express();

  app.disable('x-powered-by');
  if (config.nodeEnv === 'production') app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.frontendOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', csrfProtection);
  app.use('/api/health', createHealthRouter(databaseCheck, executionSettings, quotaCheck));
  app.use('/api/public', createPublicRouter(publicStats));
  app.use('/api', sessionVersionProtection(sessionVersionLookup));
  app.use('/api/auth', createAuthRouter(auth, emailOtp));
  app.use('/api/problems', createProblemRouter(problems));
  app.use('/api/submissions', createSubmissionRouter(submissions));
  app.use('/api/dashboard', createDashboardRouter(dashboard, leethubAnalytics));
  app.use('/api/connections', createConnectionsRouter(connections, leethubSync));
  app.use('/api/development', createGithubDevelopmentRouter(development, contributions));
  app.use('/api/patterns', createPatternRouter(patterns));
  app.use('/api/detective', createDetectiveRouter(detective));
  app.use('/api', notFound);
  if (serveFrontend) {
    const indexFile = path.join(frontendDirectory, 'index.html');
    if (!existsSync(indexFile)) throw new Error('Frontend production build is missing. Run npm run build first.');
    app.use(express.static(frontendDirectory, {
      index: false,
      dotfiles: 'deny',
      setHeaders(response, file) {
        if (file.endsWith('.html')) response.setHeader('Cache-Control', 'no-cache');
        else if (file.includes(`${path.sep}assets${path.sep}`) && /-[\w-]{8,}\.[^/]+$/.test(file)) {
          response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }));
    app.use((request, response, next) => {
      if (!['GET', 'HEAD'].includes(request.method) || !request.accepts('html') ||
          request.path.startsWith('/assets/') || request.path.split('/').some(segment => segment.includes('.'))) return next();
      response.setHeader('Cache-Control', 'no-cache');
      response.sendFile(indexFile);
    });
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

export const app = createApp();
