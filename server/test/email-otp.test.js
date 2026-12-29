import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { createEmailOtpService, OtpFlowError } from '../src/services/email-otp-service.js';
import { createBrevoEmailService, emailTemplate, EmailDeliveryError } from '../src/services/brevo-email-service.js';

const stamp = value => new Date(value).toISOString().replace('T', ' ').replace('Z', '000').slice(0, 26);
function fixture(options = {}) {
  const state = { users: [], challenges: [], auths: [], windows: new Map(), sent: [], clock: Date.parse('2026-12-28T12:00:00Z'), failSend: false };
  let queue = Promise.resolve();
  const settings = { enabled: true, apiKey: 'fixture', senderEmail: 'sender@example.test', senderName: 'SolveEmber', otpSecret: 'fixture-secret-with-at-least-32-characters', dailyGlobalLimit: options.globalLimit ?? 250, dailyAddressLimit: options.addressLimit ?? 10 };
  async function execute(sql, args = []) {
    if (sql.includes('UTC_TIMESTAMP(6)') && sql.startsWith('SELECT DATE_FORMAT')) return [[{ utc_now: stamp(state.clock) }]];
    if (sql.startsWith('SELECT id FROM email_delivery_lock')) return [[{ id: 1 }]];
    if (sql.includes('LIMIT 0')) return [[]];
    if (sql.startsWith('SELECT reserved_sends')) return [[...state.windows].filter(([key]) => key === args.join('|')).map(([, reserved_sends]) => ({ reserved_sends }))];
    if (sql.startsWith('INSERT INTO email_send_windows')) { const key = args.join('|'); state.windows.set(key, (state.windows.get(key) ?? 0) + 1); return [{ affectedRows: 1 }]; }
    if (sql.startsWith('SELECT user_id, auth_provider')) return [state.users.filter(user => user.email === args[0]).map(user => ({ ...user }))];
    if (sql.includes('FROM email_challenges WHERE email = ?')) return [state.challenges.filter(row => row.email === args[0] && row.purpose === args[1]).map(row => ({ ...row }))];
    if (sql.startsWith('INSERT INTO email_challenges')) {
      const [challenge_id, email, purpose, otp_hmac, pending_name, pending_password_hash, user_id, expires_at, resend_after] = args;
      state.challenges = state.challenges.filter(row => row.email !== email || row.purpose !== purpose);
      state.challenges.push({ challenge_id, email, purpose, otp_hmac, pending_name, pending_password_hash, user_id, expires_at, resend_after, delivery_state: 'pending', attempts: 0, consumed_at: null });
      return [{ affectedRows: 1 }];
    }
    if (sql.includes('FROM email_challenges WHERE challenge_id = ?')) return [state.challenges.filter(row => row.challenge_id === args[0] && (!args[1] || row.purpose === args[1])).map(row => ({ ...row }))];
    if (sql.startsWith('UPDATE email_challenges SET delivery_state')) { const row = state.challenges.find(row => row.challenge_id === args[0] && row.delivery_state === 'pending'); if (row) row.delivery_state = sql.includes("'sent'") ? 'sent' : 'failed'; return [{ affectedRows: row ? 1 : 0 }]; }
    if (sql.startsWith('UPDATE email_challenges SET challenge_id')) { const row = state.challenges.find(row => row.challenge_id === args[4]); Object.assign(row, { challenge_id: args[0], otp_hmac: args[1], expires_at: args[2], resend_after: args[3], delivery_state: 'pending', attempts: 0 }); return [{ affectedRows: 1 }]; }
    if (sql.startsWith('UPDATE email_challenges SET attempts')) { state.challenges.find(row => row.challenge_id === args[0]).attempts++; return [{ affectedRows: 1 }]; }
    if (sql.startsWith('UPDATE email_challenges SET consumed_at') && sql.includes('challenge_id')) { state.challenges.find(row => row.challenge_id === args[0]).consumed_at = stamp(state.clock); return [{ affectedRows: 1 }]; }
    if (sql.startsWith('UPDATE email_challenges SET consumed_at') && sql.includes('user_id')) { for (const row of state.challenges.filter(row => row.user_id === args[0] && row.purpose === 'password_reset')) row.consumed_at = stamp(state.clock); return [{ affectedRows: 1 }]; }
    if (sql.startsWith('INSERT INTO users')) { const user_id = state.users.length + 1; state.users.push({ user_id, name: args[0], email: args[1], password_hash: args[2], auth_provider: 'local', account_status: 'active', session_version: 0 }); return [{ insertId: user_id }]; }
    if (sql.includes('FROM users WHERE user_id = ?')) return [state.users.filter(row => row.user_id === args[0]).map(row => ({ ...row }))];
    if (sql.startsWith('INSERT INTO password_reset_authorizations')) { state.auths.push({ authorization_hash: args[0], challenge_id: args[1], user_id: args[2], expires_at: args[3], consumed_at: null }); return [{ affectedRows: 1 }]; }
    if (sql.includes('FROM password_reset_authorizations WHERE authorization_hash')) return [state.auths.filter(row => row.authorization_hash === args[0]).map(row => ({ ...row }))];
    if (sql.startsWith('UPDATE users SET password_hash')) { const row = state.users.find(row => row.user_id === args[1] && row.session_version === args[2] && row.password_hash === args[3]); if (row) { row.password_hash = args[0]; row.session_version++; } return [{ affectedRows: row ? 1 : 0 }]; }
    if (sql.startsWith('UPDATE password_reset_authorizations SET consumed_at')) { for (const row of state.auths.filter(row => row.user_id === args[0])) row.consumed_at = stamp(state.clock); return [{ affectedRows: 1 }]; }
    throw new Error(`Unexpected fixture SQL: ${sql.slice(0, 60)}`);
  }
  const query = execute;
  const transaction = async work => {
    const previous = queue;
    let release;
    queue = new Promise(resolve => { release = resolve; });
    await previous;
    try { return await work({ execute }); } finally { release(); }
  };
  const emailer = { send: async (to, kind, code) => { if (state.failSend) throw new Error('mock delivery failed'); state.sent.push({ to, kind, code }); } };
  return { state, service: createEmailOtpService({ query, transaction, emailer, settings }) };
}

const registration = { name: 'Ada Lovelace', email: 'ada@example.test', password: 'safe-password-123' };
const rejected = code => error => error instanceof OtpFlowError && error.code === code;

test('registration requires sent OTP, hashes pending password, consumes once, and prevents duplicate user', async () => {
  const { state, service } = fixture();
  const start = await service.startRegistration(registration);
  assert.equal(state.users.length, 0);
  assert.match(state.challenges[0].pending_password_hash, /^\$2/);
  assert.equal(state.challenges[0].otp_hmac.includes(state.sent[0].code), false);
  await assert.rejects(service.verify({ challengeId: start.challenge_id, purpose: 'registration', code: '000000' }), rejected('invalid_code'));
  const outcomes = await Promise.allSettled([0, 1].map(() => service.verify({ challengeId: start.challenge_id, purpose: 'registration', code: state.sent[0].code })));
  assert.equal(outcomes.filter(item => item.status === 'fulfilled').length, 1);
  assert.equal(state.users.length, 1);
  assert.equal((await service.startRegistration(registration)).challenge_id.length, 36);
  assert.equal(state.users.length, 1);
});

test('resend cooldown, replacement, expiry and attempt exhaustion persist in fixture storage', async () => {
  const { state, service } = fixture();
  const start = await service.startRegistration(registration);
  await assert.rejects(service.resend({ challengeId: start.challenge_id, purpose: 'registration' }), rejected('cooldown'));
  state.clock += 61_000;
  const newer = await service.resend({ challengeId: start.challenge_id, purpose: 'registration' });
  await assert.rejects(service.verify({ challengeId: start.challenge_id, purpose: 'registration', code: state.sent[0].code }), rejected('invalid_code'));
  for (let i = 0; i < 5; i++) await assert.rejects(service.verify({ challengeId: newer.challenge_id, purpose: 'registration', code: '999999' }), rejected('invalid_code'));
  await assert.rejects(service.verify({ challengeId: newer.challenge_id, purpose: 'registration', code: state.sent.at(-1).code }), rejected('invalid_code'));
  state.clock += 300_001;
  await assert.rejects(service.verify({ challengeId: newer.challenge_id, purpose: 'registration', code: state.sent.at(-1).code }), rejected('invalid_code'));
});

test('password recovery is single-use and invalidates previous session versions', async () => {
  const { state, service } = fixture();
  const start = await service.startRegistration(registration);
  await service.verify({ challengeId: start.challenge_id, purpose: 'registration', code: state.sent.at(-1).code });
  const reset = await service.startPasswordReset(registration.email);
  const verified = await service.verify({ challengeId: reset.challenge_id, purpose: 'password_reset', code: state.sent.at(-1).code });
  await service.resetPassword(verified.reset_token, 'different-password-123');
  assert.equal(state.users[0].session_version, 1);
  assert.equal(await bcrypt.compare('different-password-123', state.users[0].password_hash), true);
  await assert.rejects(service.resetPassword(verified.reset_token, 'again-password-123'), rejected('invalid_authorization'));
  assert.equal(state.sent.at(-1).kind, 'password_changed');
});

test('unknown account, delivery failure, and durable daily quota do not create users', async () => {
  const { state, service } = fixture({ globalLimit: 1 });
  const fake = await service.startPasswordReset('unknown@example.test');
  assert.equal(fake.challenge_id.length, 36);
  assert.equal(state.sent.length, 0);
  state.failSend = true;
  await assert.rejects(service.startRegistration(registration), rejected('delivery_unavailable'));
  state.failSend = false;
  await assert.rejects(service.startRegistration(registration), rejected('cooldown'));
  state.clock += 61_000;
  await assert.rejects(service.startRegistration(registration), rejected('email_limit'));
  assert.equal(state.users.length, 0);
});

test('UTC daily quota rolls over without resetting the address or global history', async () => {
  const { state, service } = fixture({ globalLimit: 1, addressLimit: 1 });
  await service.startRegistration(registration);
  state.clock += 61_000;
  await assert.rejects(service.resend({ challengeId: state.challenges[0].challenge_id, purpose: 'registration' }), rejected('email_limit'));
  state.clock = Date.parse('2026-12-29T00:00:01Z');
  await service.resend({ challengeId: state.challenges[0].challenge_id, purpose: 'registration' });
  assert.equal(state.sent.length, 2);
  assert.equal([...state.windows.values()].reduce((a, b) => a + b, 0), 4);
});

test('Brevo request uses native HTTPS API and sanitizes provider failure', async () => {
  const template = emailTemplate('registration', '123456');
  assert.match(template.htmlContent, /SolveEmber/);
  assert.match(template.textContent, /123456/);
  let calls = 0;
  const settings = { enabled: true, apiKey: 'secret-fixture', senderEmail: 'sender@example.test', senderName: 'SolveEmber' };
  const emailer = createBrevoEmailService(settings, async (url, options) => { calls++; assert.equal(url, 'https://api.brevo.com/v3/smtp/email'); assert.equal(options.headers['api-key'], settings.apiKey); return { status: 201, json: async () => ({ messageId: 'mock-id' }) }; });
  assert.equal(await emailer.send('ada@example.test', 'registration', '123456'), true);
  assert.equal(calls, 1);
  const failed = createBrevoEmailService(settings, async () => ({ status: 401 }));
  await assert.rejects(failed.send('ada@example.test', 'registration', '123456'), error => error instanceof EmailDeliveryError && !error.message.includes(settings.apiKey));
});
