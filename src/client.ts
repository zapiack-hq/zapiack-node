import { ZapiackConfigError } from './errors';
import { HttpClient } from './http';
import { Calls } from './resources/calls';
import { Email } from './resources/email';
import { Push } from './resources/push';
import { Realtime } from './resources/realtime';
import { Sms } from './resources/sms';
import { Webhooks } from './resources/webhooks';
import { Whatsapp } from './resources/whatsapp';

export interface ZapiackOptions {
  /** Your secret API key. Defaults to the `ZAPIACK_API_KEY` environment variable. */
  apiKey?: string;
  /** Defaults to https://api.zapiack.com/v1 */
  baseUrl?: string;
  /** Milliseconds before a request is given up on. Default 30000. */
  timeout?: number;
  /** Times a failed request that is safe to repeat is tried again. Default 2. */
  maxRetries?: number;
  /** Your own `fetch`, for proxies or tests. */
  fetch?: typeof fetch;
  /** Added to the User-Agent, for example `my-app/1.4.0`. */
  appInfo?: string;
  /** Allows a secret key inside a browser bundle. Almost never what you want: a key in a browser is a published key. */
  dangerouslyAllowBrowser?: boolean;
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_BASE_URL = 'https://api.zapiack.com/v1';

function inBrowser(): boolean {
  return typeof window !== 'undefined' && typeof (window as { document?: unknown }).document !== 'undefined';
}

export class Zapiack {
  readonly email: Email;
  readonly sms: Sms;
  readonly whatsapp: Whatsapp;
  readonly push: Push;
  readonly realtime: Realtime;
  readonly calls: Calls;
  readonly webhooks: Webhooks;

  constructor(apiKeyOrOptions?: string | ZapiackOptions, maybeOptions: ZapiackOptions = {}) {
    const options: ZapiackOptions = typeof apiKeyOrOptions === 'string' ? { ...maybeOptions, apiKey: apiKeyOrOptions } : { ...apiKeyOrOptions };
    const apiKey = options.apiKey ?? (typeof process !== 'undefined' ? process.env['ZAPIACK_API_KEY'] : undefined);

    if (!apiKey) throw new ZapiackConfigError('No API key. Pass it as the first argument or set ZAPIACK_API_KEY.');
    if (/^pk_/.test(apiKey)) {
      throw new ZapiackConfigError('That is a public app key, which belongs inside an app. This client needs your secret API key.');
    }
    if (inBrowser() && !options.dangerouslyAllowBrowser) {
      throw new ZapiackConfigError('This client needs your secret API key, which must never be in code that runs in a browser. Call Zapiack from your server, and give the browser a short-lived token or your own endpoint.');
    }

    const http = new HttpClient({
      apiKey,
      baseUrl: options.baseUrl ?? DEFAULT_BASE_URL,
      timeout: options.timeout ?? 30_000,
      maxRetries: options.maxRetries ?? 2,
      fetch: options.fetch ?? globalThis.fetch,
      appInfo: options.appInfo,
      sleep: options.sleep,
    });

    this.email = new Email(http);
    this.sms = new Sms(http);
    this.whatsapp = new Whatsapp(http);
    this.push = new Push(http);
    this.realtime = new Realtime(http);
    this.calls = new Calls(http);
    this.webhooks = new Webhooks();
  }
}
