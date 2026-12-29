import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { authService } from '../services/auth-service.js';
import { emailOtpService, OtpFlowError } from '../services/email-otp-service.js';
import { clearAuthCookies, createSession, issueCsrf, requireAuth, setSessionCookie } from '../middleware/auth.js';

const email = z.string().trim().toLowerCase().email().max(255);
const password = z.string().min(8).refine(value => Buffer.byteLength(value, 'utf8') <= 72,
  'Password must be at most 72 bytes');
const registerSchema = z.object({ name: z.string().trim().min(2).max(100), email, password }).strict();
const loginSchema = z.object({ email, password: z.string().min(1) }).strict();
const changePasswordSchema = z.object({ current_password: z.string().min(1), new_password: password }).strict();

function unavailable(error, response) {
  console.error('Authentication query failed:', error.code ?? 'unknown');
  response.status(503).json({ error: 'Authentication service temporarily unavailable' });
}

const challengeSchema = z.object({ challenge_id: z.string().uuid() }).strict();
const codeSchema = challengeSchema.extend({ code: z.string().regex(/^\d{6}$/) });
const resetSchema = z.object({ reset_token: z.string().min(32).max(128), new_password: password, confirm_password: z.string() }).strict();
const genericChallenge = challengeId => ({ challenge_id: challengeId ?? randomUUID(), expires_in_seconds: 300, resend_in_seconds: 60 });
const minimumRecoveryDelay = async started => {
  const remaining = 1000 - (Date.now() - started);
  if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
};
function otpError(error, response) {
  if (!(error instanceof OtpFlowError)) return unavailable(error, response);
  const replies = {
    unavailable: [503, 'Email verification is temporarily unavailable.'],
    delivery_unavailable: [503, 'Email delivery is temporarily unavailable. Please try again later.'],
    email_limit: [429, 'Email limit reached. Please try again tomorrow.'],
    cooldown: [429, 'Please wait before requesting another email.'],
    invalid_code: [400, 'Code invalid or expired. Please request a new code.'],
    invalid_authorization: [400, 'Reset authorization invalid or expired.'],
    unchanged: [400, 'Choose a different new password.'],
  };
  const [status, message] = replies[error.code] ?? replies.unavailable;
  if (error.code === 'cooldown') response.set('Retry-After', '60');
  response.status(status).json({ error: message });
}

export function createAuthRouter(service = authService, otp = emailOtpService) {
  const router = Router();
  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10,
    standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again later.' } });

  router.get('/csrf', (request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ data: { csrfToken: issueCsrf(request, response) } });
  });

  router.post('/register', authLimiter, async (_request, response) => {
    response.status(503).json({ error: 'Email verification is required. Use the registration verification flow.' });
  });

  const otpStartLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many email requests. Please try again later.' } });
  const otpVerifyLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many verification attempts. Please try again later.' } });
  router.get('/email-status', async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ data: { available: await otp.ready() } });
  });
  router.post('/registration/start', otpStartLimiter, async (request, response) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: 'Enter a name, valid email, and password of 8–72 bytes.' });
    try {
      response.status(202).json({ data: await otp.startRegistration(parsed.data) });
    } catch (error) { otpError(error, response); }
  });
  router.post('/registration/resend', otpStartLimiter, async (request, response) => {
    const parsed = challengeSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: 'Invalid challenge.' });
    try { const result = await otp.resend({ challengeId: parsed.data.challenge_id, purpose: 'registration' }); response.json({ data: genericChallenge(result.challenge_id) }); }
    catch (error) { if (error instanceof OtpFlowError && ['invalid_code', 'cooldown', 'email_limit'].includes(error.code)) return response.json({ data: genericChallenge(parsed.data.challenge_id) }); otpError(error, response); }
  });
  router.post('/registration/verify', otpVerifyLimiter, async (request, response) => {
    const parsed = codeSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: 'Enter the six-digit code.' });
    try {
      const { user } = await otp.verify({ challengeId: parsed.data.challenge_id, purpose: 'registration', code: parsed.data.code });
      const token = createSession(user);
      setSessionCookie(response, token);
      const csrfToken = issueCsrf(request, response, undefined, jwt.decode(token).jti);
      const { session_version: _version, ...publicUser } = user;
      response.status(201).json({ data: { user: publicUser, csrfToken } });
    } catch (error) { otpError(error, response); }
  });
  router.post('/password-reset/start', otpStartLimiter, async (request, response) => {
    const parsed = z.object({ email }).strict().safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: 'Enter a valid email address.' });
    const started = Date.now();
    try { const result = await otp.startPasswordReset(parsed.data.email); await minimumRecoveryDelay(started); response.status(202).json({ data: result }); }
    catch (error) { await minimumRecoveryDelay(started); if (error instanceof OtpFlowError && ['cooldown', 'email_limit', 'delivery_unavailable'].includes(error.code)) return response.status(202).json({ data: { ...genericChallenge(), masked_email: parsed.data.email.replace(/^([^@])[^@]*(?=@)/, '$1***') } }); otpError(error, response); }
  });
  router.post('/password-reset/resend', otpStartLimiter, async (request, response) => {
    const parsed = challengeSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: 'Invalid challenge.' });
    const started = Date.now();
    try { const result = await otp.resend({ challengeId: parsed.data.challenge_id, purpose: 'password_reset' }); await minimumRecoveryDelay(started); response.json({ data: genericChallenge(result.challenge_id) }); }
    catch (error) { await minimumRecoveryDelay(started); if (error instanceof OtpFlowError && ['invalid_code', 'cooldown', 'email_limit', 'delivery_unavailable'].includes(error.code)) return response.json({ data: genericChallenge(parsed.data.challenge_id) }); otpError(error, response); }
  });
  router.post('/password-reset/verify', otpVerifyLimiter, async (request, response) => {
    const parsed = codeSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: 'Enter the six-digit code.' });
    try { response.json({ data: await otp.verify({ challengeId: parsed.data.challenge_id, purpose: 'password_reset', code: parsed.data.code }) }); }
    catch (error) { otpError(error, response); }
  });
  router.post('/password-reset/complete', otpVerifyLimiter, async (request, response) => {
    const parsed = resetSchema.safeParse(request.body);
    if (!parsed.success || parsed.data.new_password !== parsed.data.confirm_password) return response.status(400).json({ error: 'Enter matching new passwords of 8–72 bytes.' });
    try {
      await otp.resetPassword(parsed.data.reset_token, parsed.data.new_password);
      clearAuthCookies(response);
      response.json({ message: 'Password updated. Please sign in again.' });
    } catch (error) { otpError(error, response); }
  });

  router.post('/login', authLimiter, async (request, response) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: 'Enter a valid email and password.' });
    try {
      const user = await service.login(parsed.data);
      if (!user) return response.status(401).json({ error: 'Invalid email or password.' });
      setSessionCookie(response, createSession(user));
      const { session_version: _version, ...publicUser } = user;
      response.json({ message: 'Login successful', data: { user: publicUser } });
    } catch (error) {
      unavailable(error, response);
    }
  });

  router.get('/me', requireAuth, async (request, response) => {
    try {
      const user = await service.profile(request.session.user_id);
      if (!user) return response.status(401).json({ error: 'Session is no longer valid' });
      response.set('Cache-Control', 'no-store');
      response.json({ data: user });
    } catch (error) {
      unavailable(error, response);
    }
  });

  const profileLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10,
    keyGenerator: request => String(request.session.user_id), standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many profile updates. Please try again later.' } });
  router.patch('/profile', requireAuth, profileLimiter, async (request, response) => {
    const parsed = z.object({ name: z.string().trim().min(2).max(100) }).strict().safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: 'Name must be 2–100 characters.' });
    try {
      const user = await service.updateName(request.session.user_id, parsed.data.name);
      if (!user) return response.status(401).json({ error: 'Session is no longer valid' });
      response.set('Cache-Control', 'no-store');
      response.json({ data: user });
    } catch (error) { unavailable(error, response); }
  });

  const passwordLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5,
    keyGenerator: request => String(request.session.user_id), standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many password change attempts. Please try again later.' } });
  router.post('/change-password', requireAuth, passwordLimiter, async (request, response) => {
    const parsed = changePasswordSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: 'Enter your current password and a new password of 8–72 bytes.' });
    try {
      const result = await service.changePassword(request.session.user_id, parsed.data.current_password,
        parsed.data.new_password, request.session.session_version);
      if (result.invalidCurrent) return response.status(401).json({ error: 'Current password is incorrect.' });
      if (result.unchanged) return response.status(400).json({ error: 'Choose a different new password.' });
      if (result.conflict) return response.status(409).json({ error: 'Your session changed. Please sign in again.' });
      const token = createSession(result.user);
      setSessionCookie(response, token);
      const csrfToken = issueCsrf(request, response, undefined, jwt.decode(token).jti);
      response.set('Cache-Control', 'no-store');
      response.json({ message: 'Password changed successfully.', data: { csrfToken } });
      void otp.notifyPasswordChanged(result.user.email);
    } catch (error) { unavailable(error, response); }
  });

  router.post('/logout', (_request, response) => {
    clearAuthCookies(response);
    response.json({ message: 'Logged out successfully' });
  });

  return router;
}
