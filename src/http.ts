import { randomUUID } from 'node:crypto';
import { errorFromResponse, ZapiackConnectionError, ZapiackError } from './errors';
import { VERSION } from './version';

export interface RequestOptions {
  /** Overrides the key generated for a send. Reuse the same key to make a repeated request safe. */
  idempotencyKey?: string;
  /** Milliseconds, for this request only. */
  timeout?: number;
  /** Retries after the first attempt, for this request only. */
  maxRetries?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export interface HttpConfig {
  apiKey: string;
  baseUrl: string;
  timeout: number;
  maxRetries: number;
  fetch: typeof fetch;
  appInfo?: string;
  sleep?: (ms: number) => Promise<void>;
}

export interface Call {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  query?: Record<string, unknown>;
  body?: unknown;
  /** A file upload: sent as multipart/form-data instead of JSON. */
  form?: FormData;
  /** A send: gets an idempotency key automatically, which is what makes retrying it safe. */
  send?: boolean;
}

const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);
const MAX_RETRY_AFTER_SECONDS = 30;
const BASE_DELAY_MS = 500;
const MAX_DELAY_MS = 8000;

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function userAgent(appInfo?: string): string {
  const runtime = typeof process !== 'undefined' && process.versions?.node ? `node/${process.versions.node}` : 'runtime/unknown';
  return `zapiack-node/${VERSION} ${runtime}${appInfo ? ` ${appInfo}` : ''}`;
}

export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, (date - now) / 1000);
}

function buildUrl(baseUrl: string, path: string, query?: Record<string, unknown>): string {
  const url = new URL(`${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === '') continue;
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}

/** Waits before attempt `attempt + 1`: half a second, doubling, with jitter; the API's own request to wait is a floor. */
export function backoffMs(attempt: number, retryAfterSeconds?: number, random: () => number = Math.random): number {
  const base = Math.min(BASE_DELAY_MS * 2 ** attempt, MAX_DELAY_MS);
  const jittered = base * (0.75 + random() * 0.5);
  return Math.round(Math.max(jittered, (retryAfterSeconds ?? 0) * 1000));
}

export class HttpClient {
  constructor(private readonly config: HttpConfig) {}

  async request<T>(call: Call, options: RequestOptions = {}): Promise<T> {
    const requestId = randomUUID();
    const idempotencyKey = call.send ? (options.idempotencyKey ?? randomUUID()) : options.idempotencyKey;
    // Repeating a request is only safe when it cannot happen twice: a read, or a send carrying an idempotency key.
    const safeToRepeat = call.method === 'GET' || call.method === 'DELETE' || idempotencyKey !== undefined;
    const maxRetries = safeToRepeat ? (options.maxRetries ?? this.config.maxRetries) : 0;
    const sleep = this.config.sleep ?? defaultSleep;
    const url = buildUrl(this.config.baseUrl, call.path, call.query);

    for (let attempt = 0; ; attempt++) {
      const controller = new AbortController();
      const timeoutMs = options.timeout ?? this.config.timeout;
      const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
      const onCallerAbort = () => controller.abort(options.signal?.reason);
      options.signal?.addEventListener('abort', onCallerAbort, { once: true });

      try {
        const response = await this.config.fetch(url, {
          method: call.method,
          headers: {
            authorization: `Bearer ${this.config.apiKey}`,
            accept: 'application/json',
            'user-agent': userAgent(this.config.appInfo),
            'x-request-id': requestId,
            ...(call.body !== undefined && !call.form ? { 'content-type': 'application/json' } : {}),
            ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
            ...options.headers,
          },
          // A form sets its own content type, with the boundary, so none is added above.
          body: call.form ?? (call.body !== undefined ? JSON.stringify(call.body) : undefined),
          signal: controller.signal,
        });

        const text = await response.text();
        let parsed: unknown;
        try {
          parsed = text ? JSON.parse(text) : undefined;
        } catch {
          parsed = undefined;
        }

        if (response.ok) return parsed as T;

        const retryAfter = parseRetryAfter(response.headers.get('retry-after'));
        const error = errorFromResponse(response.status, parsed, response.headers.get('x-request-id') ?? requestId, retryAfter);
        const mayWait = retryAfter === undefined || retryAfter <= MAX_RETRY_AFTER_SECONDS;
        if (attempt < maxRetries && RETRYABLE.has(response.status) && mayWait) {
          await sleep(backoffMs(attempt, retryAfter));
          continue;
        }
        throw error;
      } catch (error) {
        if (error instanceof ZapiackError) throw error;
        if (options.signal?.aborted) {
          throw new ZapiackConnectionError({ message: 'The request was cancelled', code: 'connection_error', requestId });
        }
        const timedOut = controller.signal.aborted;
        if (attempt < maxRetries) {
          await sleep(backoffMs(attempt));
          continue;
        }
        throw new ZapiackConnectionError({
          message: timedOut ? `The request timed out after ${timeoutMs} ms` : 'The request could not reach Zapiack',
          code: timedOut ? 'timeout' : 'connection_error',
          requestId,
        });
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener('abort', onCallerAbort);
      }
    }
  }
}
