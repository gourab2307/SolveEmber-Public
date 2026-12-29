import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export const SESSION_COOKIE = 'codebench_session';
export const CSRF_COOKIE = 'codebench_csrf';
const sessionAgeMs = 7 * 24 * 60 * 60 * 1000;
const csrfAgeMs = 60 * 60 * 1000;

export function cookieOptions() {
  return { path: '/', sameSite: 'lax', secure: config.nodeEnv === 'production' };
}

export function readCookie(request, name) {
  const header = request.headers.cookie ?? '';
  const entry = header.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`));
  return entry ? entry.slice(name.length + 1) : null;
}

export function createSession(user, secret = config.jwtSecret) {
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET is missing or too short');
  if (!Number.isSafeInteger(user.session_version) || user.session_version < 0) throw new Error('Session version is missing');
  return jwt.sign({ user_id: user.user_id, session_version: user.session_version }, secret,
    { algorithm: 'HS256', issuer: 'codebench', audience: 'codebench-web', expiresIn: '7d', jwtid: randomUUID() });
}

export function readSession(request, secret = config.jwtSecret) {
  if (Object.hasOwn(request, 'verifiedSession') && secret === config.jwtSecret) return request.verifiedSession;
  const token = readCookie(request, SESSION_COOKIE);
  if (!token || !secret) return null;
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'], issuer: 'codebench', audience: 'codebench-web' });
    return Number.isSafeInteger(payload.user_id) && payload.user_id > 0 &&
      Number.isSafeInteger(payload.session_version) && payload.session_version >= 0 ? payload : null;
  } catch {
    return null;
  }
}

export function sessionVersionProtection(lookup) {
  return async (request, response, next) => {
    if (/^\/auth\/(?:csrf|login|register|logout|email-status|registration\/(?:start|resend|verify)|password-reset\/(?:start|resend|verify|complete))\/?$/.test(request.path)) return next();
    if (!readCookie(request, SESSION_COOKIE)) { request.verifiedSession = null; return next(); }
    const session = readSession(request);
    if (!session) { clearAuthCookies(response); return response.status(401).json({ error: 'Session expired. Please sign in again.' }); }
    try {
      const version = await lookup(session.user_id);
      if (version !== session.session_version) { clearAuthCookies(response); return response.status(401).json({ error: 'Session expired. Please sign in again.' }); }
      request.verifiedSession = session;
      next();
    } catch (error) {
      console.error('Session verification failed:', error.code ?? 'unknown');
      response.status(503).json({ error: 'Session verification temporarily unavailable' });
    }
  };
}

export function requireAuth(request, response, next) {
  const session = readSession(request);
  if (!session) return response.status(401).json({ error: 'Authentication required' });
  request.session = session;
  next();
}

function csrfSignature(nonce, expiry, sessionId, secret) {
  return createHmac('sha256', secret).update(`${nonce}.${expiry}.${sessionId}`).digest('base64url');
}

export function issueCsrf(request, response, secret = config.jwtSecret, sessionIdOverride) {
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET is missing or too short');
  const nonce = randomBytes(24).toString('base64url');
  const expiry = Date.now() + csrfAgeMs;
  const sessionId = sessionIdOverride ?? readSession(request, secret)?.jti ?? 'anonymous';
  const token = `${nonce}.${expiry}.${csrfSignature(nonce, expiry, sessionId, secret)}`;
  response.cookie(CSRF_COOKIE, token, { ...cookieOptions(), httpOnly: false, maxAge: csrfAgeMs });
  return token;
}

export function csrfProtection(request, response, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
  const origin = request.get('origin');
  if (!origin || ![config.frontendOrigin, config.apiOrigin].includes(origin)) {
    return response.status(403).json({ error: 'Request origin not allowed' });
  }
  const cookie = readCookie(request, CSRF_COOKIE);
  const header = request.get('x-csrf-token');
  if (!cookie || !header || cookie !== header) return response.status(403).json({ error: 'Invalid CSRF token' });
  const [nonce, expiryText, signature] = cookie.split('.');
  const expiry = Number(expiryText);
  if (!nonce || !signature || !Number.isSafeInteger(expiry) || expiry <= Date.now() || !config.jwtSecret) {
    return response.status(403).json({ error: 'Invalid CSRF token' });
  }
  const sessionId = readSession(request)?.jti ?? 'anonymous';
  const expected = csrfSignature(nonce, expiryText, sessionId, config.jwtSecret);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
    return response.status(403).json({ error: 'Invalid CSRF token' });
  }
  next();
}

export function setSessionCookie(response, token) {
  response.cookie(SESSION_COOKIE, token, { ...cookieOptions(), httpOnly: true, maxAge: sessionAgeMs });
}

export function clearAuthCookies(response) {
  response.clearCookie(SESSION_COOKIE, { ...cookieOptions(), httpOnly: true });
  response.clearCookie(CSRF_COOKIE, { ...cookieOptions(), httpOnly: false });
}
