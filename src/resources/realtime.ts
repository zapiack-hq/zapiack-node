import { RequestOptions } from '../http';
import { Dict, Resource } from './base';

export type RealtimeAction = 'subscribe' | 'publish' | 'presence' | 'history' | 'signal';

export interface RealtimeTokenParams {
  /** Your id for the person. Messages they send carry it. */
  userId?: string | null;
  /** What this token may do, by channel pattern, for example `{ "chat:*": ["subscribe", "publish"] }`. Project rules can narrow it, never widen it. */
  capabilities: Record<string, RealtimeAction[]>;
  ttlSeconds?: number;
}

export interface RealtimePublishParams {
  /** Default `message`. */
  event?: string;
  data?: unknown;
  /** Who the message is from. */
  from?: string;
  /** Keep it in the channel's history. */
  persist?: boolean;
}

export interface RealtimePublishResult {
  msgId: string;
  /** How many connections it reached. */
  delivered: number;
}

export interface RealtimeMessage {
  msgId: string;
  channel: string;
  event: string;
  data: unknown;
  from: string | null;
  ts: number;
  [key: string]: unknown;
}

export class Realtime extends Resource {
  /** A short-lived token for the Realtime SDK in your app. Your server mints it; the app never holds the API key. */
  token(params: RealtimeTokenParams, options?: RequestOptions): Promise<{ token: string } & Dict> {
    return this.http.request({ method: 'POST', path: 'realtime/tokens', body: params, send: true }, options);
  }

  /** Sends a message into a channel from your server. */
  publish(channel: string, params: RealtimePublishParams = {}, options?: RequestOptions): Promise<RealtimePublishResult> {
    return this.http.request({ method: 'POST', path: `realtime/channels/${encodeURIComponent(channel)}/publish`, body: params, send: true }, options);
  }

  /** Up to 100 messages in one request. One bad message does not fail the rest: its result is `{ error }`. */
  publishBatch(events: Array<RealtimePublishParams & { channel: string }>, options?: RequestOptions): Promise<{ results: Array<RealtimePublishResult | { error: string }> }> {
    return this.http.request({ method: 'POST', path: 'realtime/publish/batch', body: { events }, send: true }, options);
  }

  /** Stored messages, newest first. Only messages published with `persist: true` are kept. */
  history(channel: string, params: { limit?: number; before?: string } = {}, options?: RequestOptions): Promise<{ messages: RealtimeMessage[] } & Dict> {
    return this.http.request({ method: 'GET', path: `realtime/channels/${encodeURIComponent(channel)}/history`, query: { ...params } }, options);
  }

  /** Who is in a channel right now. */
  presence(channel: string, options?: RequestOptions): Promise<{ members: Array<{ userId: string; [key: string]: unknown }> } & Dict> {
    return this.http.request({ method: 'GET', path: `realtime/channels/${encodeURIComponent(channel)}/presence` }, options);
  }

  channels(params: { search?: string } = {}, options?: RequestOptions): Promise<{ channels: Array<{ name: string; [key: string]: unknown }> } & Dict> {
    return this.http.request({ method: 'GET', path: 'realtime/channels', query: { ...params } }, options);
  }

  /** Closes one connection. */
  disconnectConnection(connectionId: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `realtime/connections/${encodeURIComponent(connectionId)}/disconnect`, send: true }, options);
  }

  /** Closes every connection a person has, for example when they sign out everywhere. */
  disconnectUser(userId: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `realtime/users/${encodeURIComponent(userId)}/disconnect`, send: true }, options);
  }
}
