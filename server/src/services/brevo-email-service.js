import { config } from '../config/env.js';

export class EmailDeliveryError extends Error {
  constructor(code = 'delivery_unavailable') { super('Email delivery is temporarily unavailable'); this.code = code; }
}

export function emailTemplate(kind, code) {
  const titles = {
    registration: 'Verify your SolveEmber email',
    password_reset: 'Reset your SolveEmber password',
    password_changed: 'Your SolveEmber password was changed',
  };
  const title = titles[kind];
  if (!title || (kind !== 'password_changed' && !/^\d{6}$/.test(code ?? ''))) throw new Error('Invalid email template');
  const intro = kind === 'registration' ? 'Welcome to SolveEmber. Enter this code to verify your email and finish creating your account.' :
    kind === 'password_reset' ? 'Enter this code to authorize a password reset. If you did not request this, you can ignore this email.' :
    'Your password was changed successfully. If you did not make this change, contact support immediately.';
  const codeBlock = kind === 'password_changed' ? '' : `<div style="margin:24px 0;padding:20px;background:#24262b;border-left:4px solid #ff7848;border-radius:8px"><div style="font-size:12px;color:#ffae83;text-transform:uppercase;letter-spacing:.1em">One-time verification code</div><div style="margin-top:8px;font-size:32px;letter-spacing:.18em;font-weight:700;color:#fff">${code}</div><div style="margin-top:8px;color:#b8bac1;font-size:13px">Expires in 5 minutes. Never share this code.</div></div>`;
  return {
    subject: title,
    htmlContent: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#090a0c;color:#f5f5f5;font-family:Arial,sans-serif"><div style="max-width:560px;margin:24px auto;padding:28px;background:#17191d;border:1px solid #34373d;border-radius:16px"><div style="color:#ff7848;font-size:24px;font-weight:700">SolveEmber</div><h1 style="font-size:26px;margin:26px 0 12px">${title}</h1><p style="color:#c4c6cc;line-height:1.6">${intro}</p>${codeBlock}<p style="color:#90939b;font-size:13px;line-height:1.6">This message was sent by SolveEmber for account security.</p></div></body></html>`,
    textContent: `SolveEmber\n\n${title}\n\n${intro}${kind === 'password_changed' ? '' : `\n\nOne-time verification code: ${code}\nExpires in 5 minutes. Never share this code.`}\n\nThis message was sent by SolveEmber for account security.`,
  };
}

export function createBrevoEmailService(settings = config.email, request = fetch) {
  return {
    async send(to, kind, code) {
      if (!settings.enabled || !settings.apiKey || !settings.senderEmail || !settings.senderName) throw new EmailDeliveryError('delivery_unavailable');
      const content = emailTemplate(kind, code);
      let response;
      try {
        response = await request('https://api.brevo.com/v3/smtp/email', {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
          headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'api-key': settings.apiKey },
          body: JSON.stringify({ sender: { email: settings.senderEmail, name: settings.senderName }, to: [{ email: to }], ...content }),
        });
      } catch { throw new EmailDeliveryError(); }
      if (response.status !== 201) throw new EmailDeliveryError(response.status === 429 ? 'delivery_rate_limited' : 'delivery_unavailable');
      let body;
      try { body = await response.json(); } catch { throw new EmailDeliveryError(); }
      if (typeof body?.messageId !== 'string') throw new EmailDeliveryError();
      return true;
    },
  };
}

export const brevoEmailService = createBrevoEmailService();
