import 'dotenv/config';
import { existsSync } from 'node:fs';
import { readExecutionConfig } from '../judge/execution-config.js';

function integer(value, fallback, min, max, name) {
  const parsed = Number(value ?? fallback);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) throw new Error(`${name} is invalid`);
  return parsed;
}
function httpsOrigin(value, name) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`${name} must be a public HTTPS origin`); }
  if (url.protocol !== 'https:' || url.origin !== value || url.username || url.password ||
      ['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]'].includes(url.hostname)) throw new Error(`${name} must be a public HTTPS origin`);
  return url.origin;
}

export function readAppConfig(env = process.env) {
  if (env.NODE_ENV && !['development', 'test', 'production'].includes(env.NODE_ENV)) throw new Error('NODE_ENV is invalid');
  const production = env.NODE_ENV === 'production';
  if (production) for (const name of ['GITHUB_ENABLED', 'JUDGE0_ENABLED', 'ORACLE_EXECUTION_ENABLED', 'EMAIL_OTP_ENABLED']) {
    if (env[name] !== undefined && !['true', 'false'].includes(env[name])) throw new Error(`${name} must be true or false`);
  }
  const port = integer(env.PORT, 5050, 1, 65535, 'PORT');
  const dbPort = integer(env.DB_PORT, 3306, 1, 65535, 'DB_PORT');
  const activityTimezone = env.ACTIVITY_TIMEZONE ?? 'Asia/Kolkata';
  try { new Intl.DateTimeFormat('en', { timeZone: activityTimezone }); }
  catch { throw new Error('ACTIVITY_TIMEZONE must be a valid IANA timezone'); }
  const github = {
    clientId: env.GITHUB_APP_CLIENT_ID ?? '', clientSecret: env.GITHUB_APP_CLIENT_SECRET ?? '',
    callbackUrl: env.GITHUB_APP_CALLBACK_URL ?? '', encryptionKey: env.GITHUB_TOKEN_ENCRYPTION_KEY ?? '',
  };
  github.enabled = env.GITHUB_ENABLED === 'false' ? false : env.GITHUB_ENABLED === 'true' || Object.values(github).some(Boolean);
  const result = {
    nodeEnv: env.NODE_ENV ?? 'development', host: env.HOST ?? (production ? '0.0.0.0' : '127.0.0.1'), port,
    frontendOrigin: env.FRONTEND_ORIGIN ?? 'http://127.0.0.1:3000', apiOrigin: env.API_ORIGIN ?? 'http://127.0.0.1:5050',
    jwtSecret: env.JWT_SECRET ?? '', activityTimezone, github,
    oracleExecutionEnabled: env.ORACLE_EXECUTION_ENABLED === 'true' || (!production && env.ORACLE_EXECUTION_ENABLED !== 'false'),
    email: {
      enabled: env.EMAIL_OTP_ENABLED === 'true', apiKey: env.BREVO_API_KEY ?? '',
      senderEmail: env.BREVO_SENDER_EMAIL ?? '', senderName: env.BREVO_SENDER_NAME ?? '',
      otpSecret: env.OTP_HMAC_SECRET ?? '',
      dailyGlobalLimit: integer(env.EMAIL_DAILY_GLOBAL_LIMIT, 250, 1, 100000, 'EMAIL_DAILY_GLOBAL_LIMIT'),
      dailyAddressLimit: integer(env.EMAIL_DAILY_PER_ADDRESS_LIMIT, 10, 1, 1000, 'EMAIL_DAILY_PER_ADDRESS_LIMIT'),
    },
    database: {
      host: env.DB_HOST ?? '127.0.0.1', port: dbPort, name: env.DB_NAME ?? '', user: env.DB_USER ?? '', password: env.DB_PASSWORD ?? '',
      ssl: env.DB_SSL === 'true', sslCaPath: env.DB_SSL_CA_PATH ?? '',
      connectionLimit: integer(env.DB_POOL_LIMIT, production ? 5 : 10, 1, 20, 'DB_POOL_LIMIT'),
      queueLimit: integer(env.DB_QUEUE_LIMIT, production ? 20 : 0, 0, 1000, 'DB_QUEUE_LIMIT'),
      connectionMaxAgeMs: integer(env.DB_CONNECTION_MAX_AGE_MS, 300000, 30000, 1800000, 'DB_CONNECTION_MAX_AGE_MS'),
    },
  };
  if (production) {
    if (result.host !== '0.0.0.0') throw new Error('Production HOST must be 0.0.0.0');
    if (result.jwtSecret.length < 32) throw new Error('Production JWT_SECRET must be at least 32 characters');
    httpsOrigin(result.frontendOrigin, 'FRONTEND_ORIGIN');
    httpsOrigin(result.apiOrigin, 'API_ORIGIN');
    if (result.frontendOrigin !== result.apiOrigin) throw new Error('Production origins must match for same-origin sessions');
    if (!result.database.name || !result.database.user || !result.database.password ||
        ['localhost', '127.0.0.1', '0.0.0.0'].includes(result.database.host) || !result.database.ssl)
      throw new Error('Production database settings require a remote host, credentials and DB_SSL=true');
    if (result.database.sslCaPath && !existsSync(result.database.sslCaPath)) throw new Error('DB_SSL_CA_PATH is unavailable');
    if (github.enabled && (!github.clientId || !github.clientSecret || !/^[a-f0-9]{64}$/i.test(github.encryptionKey) ||
        github.callbackUrl !== `${result.apiOrigin}/api/connections/github/callback`)) throw new Error('Production GitHub configuration is incomplete');
    if (env.JUDGE0_ENABLED === 'true') readExecutionConfig(env);
  }
  if (result.email.enabled && (!result.email.apiKey.trim() || !result.email.senderName.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email.senderEmail) || result.email.otpSecret.length < 32 ||
      result.email.otpSecret === result.jwtSecret)) throw new Error('Email verification configuration is incomplete');
  return result;
}

export const config = readAppConfig();
