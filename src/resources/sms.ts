import { RequestOptions } from '../http';
import { Resource } from './base';

export interface SendSmsParams {
  /** The recipient, with or without the country code. */
  phone: string;
  /** Two-letter country code of the recipient, for example `NG`. */
  country: string;
  message: string;
}

export interface SendSmsResult {
  message: string;
  status: string;
  queued: number;
}

export class Sms extends Resource {
  /** Sends one SMS. Repeating the call with the same `idempotencyKey` never sends or charges it twice. */
  send(params: SendSmsParams, options?: RequestOptions): Promise<SendSmsResult> {
    return this.http.request({ method: 'POST', path: 'sms/send', body: params, send: true }, options);
  }

  /** Sends many SMS in one request. */
  sendBatch(messages: SendSmsParams[], options?: RequestOptions): Promise<SendSmsResult> {
    return this.http.request({ method: 'POST', path: 'sms/send/batch', body: messages, send: true }, options);
  }
}
