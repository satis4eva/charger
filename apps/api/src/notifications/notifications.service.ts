import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { env } from '../config';
import { PrismaService } from '../common/prisma.service';

export interface PushAction {
  id: string;
  title: string;
}

/**
 * One place to tell people things. Writes an in-app notification, then sends push, email
 * and SMS as asked. Each channel logs instead of sending when its API key isn't set,
 * so the whole platform runs locally with no accounts.
 */
@Injectable()
export class NotificationsService {
  private readonly log = new Logger('Notify');

  constructor(private readonly prisma: PrismaService) {}

  async notify(
    userId: string,
    n: {
      type: string;
      title: string;
      body: string;
      data?: Record<string, unknown>;
      channels?: Array<'push' | 'email' | 'sms'>;
      /** Buttons shown on the push notification, e.g. Accept / Decline. */
      actions?: PushAction[];
      emailHtml?: string;
    },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return;
    await this.prisma.notification.create({
      data: { userId, type: n.type, title: n.title, body: n.body, data: (n.data ?? {}) as object },
    });
    const channels = n.channels ?? ['push'];
    const jobs: Promise<unknown>[] = [];
    if (channels.includes('push') && user.pushTokens.length) {
      jobs.push(this.sendPush(user.pushTokens, n.title, n.body, { ...n.data, type: n.type }, n.actions));
    }
    if (channels.includes('email')) jobs.push(this.sendEmail(user.email, n.title, n.emailHtml ?? `<p>${escapeHtml(n.body)}</p>`));
    if (channels.includes('sms') && user.phone) jobs.push(this.sendSms(user.phone, `${n.title}: ${n.body}`));
    const results = await Promise.allSettled(jobs);
    results.filter((r) => r.status === 'rejected').forEach((r) => this.log.warn((r as PromiseRejectedResult).reason));
  }

  /** Expo Push API — works for both iOS (APNs) and Android (FCM). */
  async sendPush(tokens: string[], title: string, body: string, data: Record<string, unknown>, actions?: PushAction[]) {
    const messages = tokens.map((to) => ({
      to,
      title,
      body,
      data,
      sound: 'default',
      // categoryId maps to the notification category registered in the app (see apps/mobile/lib/push.ts)
      categoryId: actions?.length ? 'booking_request' : undefined,
    }));
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(env().EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${env().EXPO_ACCESS_TOKEN}` } : {}),
      },
      body: JSON.stringify(messages),
    });
    if (!res.ok) throw new Error(`Expo push failed: ${res.status}`);
  }

  /** Resend email API. */
  async sendEmail(to: string, subject: string, html: string) {
    const key = env().RESEND_API_KEY;
    if (!key) {
      this.log.log(`[email → ${to}] ${subject}`);
      return;
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env().EMAIL_FROM, to, subject, html: emailLayout(subject, html) }),
    });
    if (!res.ok) throw new Error(`Resend failed: ${res.status} ${await res.text()}`);
  }

  /** Twilio SMS API. Replies (YES/NO to accept a booking) come back to /webhooks/sms. */
  async sendSms(to: string, body: string) {
    const e = env();
    if (!e.TWILIO_ACCOUNT_SID || !e.TWILIO_AUTH_TOKEN || !e.TWILIO_FROM) {
      this.log.log(`[sms → ${to}] ${body}`);
      return;
    }
    const auth = Buffer.from(`${e.TWILIO_ACCOUNT_SID}:${e.TWILIO_AUTH_TOKEN}`).toString('base64');
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${e.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: to, From: e.TWILIO_FROM, Body: body }),
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => ({}) as { code?: number; message?: string });
      this.log.warn(`Twilio refused SMS to ${to.slice(0, 5)}…: ${res.status} ${detail.code ?? ''} ${detail.message ?? ''}`);
      throw new Error(`Twilio failed: ${res.status} ${detail.code ?? ''}`);
    }
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function emailLayout(title: string, inner: string) {
  return `<!doctype html><html><body style="margin:0;background:#f4f6f5;font-family:Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;padding:28px">
<tr><td style="font-size:20px;font-weight:bold;color:#0b6b4f;padding-bottom:12px">EVShare</td></tr>
<tr><td style="font-size:18px;font-weight:bold;color:#111;padding-bottom:8px">${escapeHtml(title)}</td></tr>
<tr><td style="font-size:15px;line-height:1.5;color:#333">${inner}</td></tr>
<tr><td style="font-size:12px;color:#888;padding-top:24px">Powered by dbsgroup.io</td></tr>
</table></td></tr></table></body></html>`;
}

@Global()
@Module({ providers: [NotificationsService], exports: [NotificationsService] })
export class NotificationsModule {}
