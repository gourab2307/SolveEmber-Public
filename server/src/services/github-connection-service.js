import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { config } from '../config/env.js';
import { githubStore } from './github-store.js';
import { githubClient } from './github-client.js';

const hash = value => createHash('sha256').update(value).digest('hex');
const base64 = bytes => Buffer.from(bytes).toString('base64url');
const expiration = seconds => new Date(Date.now() + seconds * 1000);
const validId = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;

export class ConnectionError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export function createGithubConnectionService({ store = githubStore, github = githubClient, settings = config.github } = {}) {
  const key = /^[a-f0-9]{64}$/i.test(settings.encryptionKey) ? Buffer.from(settings.encryptionKey, 'hex') : null;
  const configured = settings.enabled !== false && Boolean(settings.clientId && settings.clientSecret && settings.callbackUrl && key);
  const requireConfig = () => { if (!configured) throw new ConnectionError('GitHub connection is not configured yet.', 503); };
  const encrypt = value => {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
    return [base64(iv), base64(cipher.getAuthTag()), base64(body)].join('.');
  };
  const decrypt = value => {
    const [iv, tag, body] = value.split('.').map(part => Buffer.from(part, 'base64url'));
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString());
  };
  const tokenParameters = { clientId: settings.clientId, clientSecret: settings.clientSecret, callbackUrl: settings.callbackUrl };
  async function accessToken(userId) {
    const connection = await store.connection(userId);
    if (!connection) throw new ConnectionError('Connect GitHub first.', 404);
    let tokens = decrypt(connection.token_encrypted);
    if (new Date(connection.token_expires_at).getTime() < Date.now() + 60000) {
      if (!tokens.refresh_token) throw new ConnectionError('Reconnect GitHub to renew access.', 401);
      const result = await github.refresh({ ...tokenParameters, refreshToken: tokens.refresh_token });
      if (!result.refresh_token || !validId(result.expires_in)) throw new ConnectionError('Reconnect GitHub to renew access.', 401);
      tokens = result;
      await store.updateToken(userId, encrypt(tokens), expiration(Number(result.expires_in)));
    }
    return tokens.access_token;
  }
  return {
    configured: () => configured,
    async start(userId, jti) {
      requireConfig();
      const state = base64(randomBytes(32));
      const verifier = base64(randomBytes(48));
      await store.addState({ hash: hash(state), userId, jti, verifier: encrypt({ verifier }), expires: expiration(600) });
      const url = new URL('https://github.com/login/oauth/authorize');
      url.search = new URLSearchParams({ client_id: settings.clientId, redirect_uri: settings.callbackUrl,
        state, code_challenge: base64(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256',
        scope: 'offline_access' }).toString();
      return url.toString();
    },
    async callback(userId, jti, { state, code, error }) {
      requireConfig();
      if (typeof state !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(state)) throw new ConnectionError('Invalid GitHub authorization state.');
      const encrypted = await store.consumeState(hash(state), userId, jti);
      if (!encrypted) throw new ConnectionError('GitHub authorization expired or was already used.');
      if (error) return { denied: true };
      if (typeof code !== 'string' || !code || code.length > 512) throw new ConnectionError('GitHub did not return an authorization code.');
      const { verifier } = decrypt(encrypted);
      const tokens = await github.exchange({ ...tokenParameters, code, verifier });
      if (!tokens.refresh_token || !validId(tokens.expires_in)) throw new ConnectionError('GitHub did not issue an expiring token.', 502);
      const identity = await github.identity(tokens.access_token);
      if (!validId(identity.id) || !identity.login) throw new ConnectionError('GitHub identity could not be verified.', 502);
      let result;
      try {
        result = await store.saveConnection({ userId, githubId: Number(identity.id), login: identity.login,
          encrypted: encrypt(tokens), expires: expiration(Number(tokens.expires_in)) });
      } catch (failure) {
        if (failure.code === 'ER_DUP_ENTRY') result = { conflict: true };
        else throw failure;
      }
      if (result.conflict) {
        await github.revokeToken({ clientId: settings.clientId, clientSecret: settings.clientSecret, token: tokens.access_token }).catch(() => {});
        throw new ConnectionError('This GitHub account is already connected to another SolveEmber account.', 409);
      }
      return { connected: true };
    },
    async status(userId) {
      if (!configured) return { configured: false, connected: false, repositories: [] };
      const connection = await store.connection(userId);
      return { configured: true, connected: Boolean(connection), github_login: connection?.github_login ?? null,
        github_user_id: connection?.github_user_id ?? null, connected_at: connection?.connected_at ?? null,
        repositories: connection ? await store.selected(userId) : [] };
    },
    async repositories(userId) {
      requireConfig();
      const token = await accessToken(userId);
      return github.repositories(token);
    },
    async calendarAccess(userId) {
      requireConfig();
      const connection = await store.connection(userId);
      if (!connection) throw new ConnectionError('Connect GitHub first.', 404);
      return { token: await accessToken(userId), githubUserId: Number(connection.github_user_id) };
    },
    async authorizedRepository(userId, repositoryId) {
      requireConfig();
      if (!validId(repositoryId)) throw new ConnectionError('Invalid repository ID.');
      const selected = await store.selectedForSync(userId, Number(repositoryId));
      if (!selected) throw new ConnectionError('Repository is not selected for this account.', 404);
      const token = await accessToken(userId);
      const available = await github.repositories(token);
      const repo = available.find(item => Number(item.id) === Number(repositoryId)
        && Number(item.installation_id) === Number(selected.installation_id));
      if (!repo || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo.full_name))
        throw new ConnectionError('Repository access is no longer authorized by GitHub.', 403);
      return { token, repo, selected };
    },
    async authorizedDevelopmentRepository(userId, repositoryId) {
      requireConfig();
      if (!validId(repositoryId)) throw new ConnectionError('Invalid repository ID.');
      const selected = await store.selectedDevelopmentForSync(userId, Number(repositoryId));
      if (!selected) throw new ConnectionError('Repository is not selected for development activity.', 404);
      const token = await accessToken(userId);
      const available = await github.repositories(token);
      const repo = available.find(item => Number(item.id) === Number(repositoryId)
        && Number(item.installation_id) === Number(selected.installation_id));
      if (!repo || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo.full_name))
        throw new ConnectionError('Repository access is no longer authorized by GitHub.', 403);
      return { token, repo, selected };
    },
    async select(userId, repositoryId) {
      requireConfig();
      if (!validId(repositoryId)) throw new ConnectionError('Invalid repository ID.');
      const token = await accessToken(userId);
      const repos = await github.repositories(token);
      const repo = repos.find(item => Number(item.id) === Number(repositoryId));
      if (!repo) throw new ConnectionError('Repository is not authorized for this GitHub App.', 403);
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo.full_name)) throw new ConnectionError('Invalid repository name.');
      const audit = await github.inspect(token, repo);
      if (!audit.compatible) throw new ConnectionError('This repository does not contain a recognizable LeetHub solution layout.', 422);
      await store.select(userId, repo);
      return { id: repo.id, full_name: repo.full_name, ...audit };
    },
    async removeSelected(userId, repositoryId) {
      if (!validId(repositoryId)) throw new ConnectionError('Invalid repository ID.');
      return store.removeSelected(userId, Number(repositoryId));
    },
    async disconnect(userId) {
      requireConfig();
      const connection = await store.connection(userId);
      if (!connection) return false;
      let token;
      try { token = await accessToken(userId); }
      catch (error) {
        if (error.status !== 401) throw error;
        try { await github.revoke({ clientId: settings.clientId, clientSecret: settings.clientSecret,
          token: decrypt(connection.token_encrypted).access_token }); }
        catch (revokeError) {
          if (revokeError.status !== 404) throw new ConnectionError('Could not verify GitHub revocation. Revoke the app in GitHub settings and retry.', 503);
        }
        return store.disconnect(userId);
      }
      try { await github.revoke({ clientId: settings.clientId, clientSecret: settings.clientSecret, token }); }
      catch (error) {
        if (error.status !== 404) throw new ConnectionError('Could not revoke GitHub access. Please retry or revoke the app in GitHub settings.', 503);
      }
      return store.disconnect(userId);
    },
  };
}

export const githubConnectionService = createGithubConnectionService();
