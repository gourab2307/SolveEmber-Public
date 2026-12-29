import { config } from '../config/env.js';

export function notFound(request, response) {
  response.status(404).json({ error: 'Resource not found' });
}

export function errorHandler(error, _request, response, _next) {
  if (response.headersSent) return;

  if (error.type === 'entity.too.large') {
    response.status(413).json({ error: 'Request body is too large' });
    return;
  }
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    response.status(400).json({ error: 'Invalid JSON request body' });
    return;
  }

  if (config.nodeEnv === 'production') console.error('Unhandled request error:', error.code ?? error.name ?? 'unknown');
  else console.error(error);
  response.status(500).json({ error: 'Internal server error' });
}

