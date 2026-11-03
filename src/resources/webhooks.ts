import { createHmac, timingSafeEqual } from 'node:crypto';
import { ZapiackSignatureError } from '../errors';

export interface VerifyOptions {
  /** How old a signed request may be, in seconds. Default 300. */
  toleranceSeconds?: number;
  /** The current time in seconds. For tests. */
  now?: number;
}

/** What Zapiack sends for push events: up to 100 at a time. */
export interface PushWebhookEvent {
  type: 'push.clicked' | 'push.action' | 'push.screen' | 'push.event' | 'push.converted' | 'push.received';
  messageId: string;
  deliveryId: string;
  sessionId: string | null;
  externalUserId: string | null;
  platform: 'ios' | 'android' | 'web' | 'huawei';
  at: string;
  [field: string]: unknown;
}

export type WebhookPayload<T = Record<string, unknown>> = T;

function signatureOf(secret: string, timestamp: number | string, body: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

/**
 * Checks and reads a webhook. Pass the **raw** request body (before any JSON parsing), the `Zapiack-Signature` header and your
 * endpoint's signing secret. Returns the parsed body, or throws `ZapiackSignatureError` when the signature is missing, wrong or
 * older than the tolerance.
 */
export class Webhooks {
  verify<T = { events: PushWebhookEvent[] }>(rawBody: string | Uint8Array, signatureHeader: string | undefined | null, secret: string, options: VerifyOptions = {}): WebhookPayload<T> {
    const body = typeof rawBody === 'string' ? rawBody : Buffer.from(rawBody).toString('utf8');
    const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(signatureHeader ?? '');
    if (!match) throw new ZapiackSignatureError('The Zapiack-Signature header is missing or malformed');

    const timestamp = Number(match[1]);
    const now = options.now ?? Math.floor(Date.now() / 1000);
    if (Math.abs(now - timestamp) > (options.toleranceSeconds ?? 300)) throw new ZapiackSignatureError('The webhook is too old, or its clock is wrong');

    const expected = Buffer.from(signatureOf(secret, match[1] as string, body), 'hex');
    const given = Buffer.from(match[2] as string, 'hex');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new ZapiackSignatureError('The webhook signature does not match');

    try {
      return JSON.parse(body) as WebhookPayload<T>;
    } catch {
      throw new ZapiackSignatureError('The webhook body is not valid JSON');
    }
  }

  /** Whether a webhook is genuine, without reading it. */
  isValid(rawBody: string | Uint8Array, signatureHeader: string | undefined | null, secret: string, options: VerifyOptions = {}): boolean {
    try {
      this.verify(rawBody, signatureHeader, secret, options);
      return true;
    } catch {
      return false;
    }
  }

  /** Signs a body the way Zapiack does: for testing your own webhook handler. */
  sign(secret: string, body: string, timestamp: number = Math.floor(Date.now() / 1000)): string {
    return `t=${timestamp},v1=${signatureOf(secret, timestamp, body)}`;
  }
}
