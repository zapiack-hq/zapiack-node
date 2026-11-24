import { RequestOptions } from '../http';
import { Dict, Resource } from './base';

export type CallRoomMode = 'call' | 'group' | 'live';
export type CallRole = 'host' | 'speaker' | 'listener';
export type CallMediaKind = 'audio' | 'video' | 'screen';
export type CallState = 'RINGING' | 'ACTIVE' | 'ENDED';
export type CallInviteState = 'RINGING' | 'ACCEPTED' | 'DECLINED' | 'MISSED' | 'CANCELLED' | 'BUSY' | 'LEFT';
export type CallEndReason = 'COMPLETED' | 'DECLINED' | 'MISSED' | 'CANCELLED' | 'BUSY' | 'FAILED';
export type CallWebhookEvent = 'room.started' | 'room.ended' | 'participant.joined' | 'participant.left' | 'call.ringing' | 'call.accepted' | 'call.ended';

/** What a person needs to join: hand `token` to the app, which passes it to the Calls SDK. Never the API key. */
export interface CallToken {
  token: string;
  expiresAt?: string;
  [key: string]: unknown;
}

export interface CallInvitee {
  identity: string;
  state: CallInviteState;
  respondedAt: string | null;
}

export interface CallRecord {
  id: string;
  caller: string;
  callee: string | null;
  callees: CallInvitee[];
  state: CallState;
  endReason: CallEndReason | null;
  mediaKind: 'audio' | 'video';
  ringAt: string | null;
  answeredAt: string | null;
  endedAt: string | null;
  createdAt: string;
}

export interface CallParticipant {
  id: string;
  identity: string;
  role: CallRole;
  joinedAt: string;
  leftAt: string | null;
  audioSeconds: number;
  videoSeconds: number;
}

export interface CallRoom {
  id: string;
  name: string;
  mode: CallRoomMode;
  status: 'ACTIVE' | 'ENDED';
  maxStage: number;
  maxAudience: number;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  call?: CallRecord | null;
  participants?: CallParticipant[];
  [key: string]: unknown;
}

export interface StartCallParams {
  /** Who is calling. Their token comes back in the result. */
  caller: string;
  /** One person to ring. Give this or `callees`. */
  callee?: string;
  /** Several people to ring, up to 49. Everyone who answers joins the same room. */
  callees?: string[];
  mediaKind?: 'audio' | 'video';
  /** Shown to the people rung, and sent in the push, for example a name and a picture. */
  data?: Record<string, string | number | boolean>;
  /** The push sent to anyone who is offline. */
  push?: { title?: string; body?: string };
  /** The push app to send through, when the project has more than one. */
  pushAppId?: string;
}

export interface StartCallResult {
  call: CallRecord;
  roomId: string;
  token: CallToken | string;
  [key: string]: unknown;
}

export interface CreateRoomParams {
  name: string;
  /** `call` holds 2, `group` up to 50, `live` up to 6 on stage and 500 listening. Default `group`. */
  mode?: CallRoomMode;
  maxStage?: number;
  maxAudience?: number;
  region?: string;
}

export interface CallTokenParams {
  roomId: string;
  /** Your own id for the person. */
  identity: string;
  /** Default `speaker`. A `listener` can receive but never send. */
  role?: CallRole;
  /** Narrows what this person may send. */
  kinds?: CallMediaKind[];
  ttlSeconds?: number;
  maxSessionSeconds?: number;
}

export interface ListRoomsParams {
  status?: 'ACTIVE' | 'ENDED';
  page?: number;
  pageSize?: number;
}

export interface CallWebhook {
  id: string;
  url: string;
  events: CallWebhookEvent[];
  isActive: boolean;
  createdAt: string;
  /** Only on the response that creates it. Keep it: it signs every delivery and is never shown again. */
  secret?: string;
}

export class CallWebhooks extends Resource {
  list(options?: RequestOptions): Promise<{ webhooks: CallWebhook[] } & Dict> {
    return this.http.request({ method: 'GET', path: 'calls/webhooks' }, options);
  }

  create(params: { url: string; events: CallWebhookEvent[] }, options?: RequestOptions): Promise<CallWebhook> {
    return this.http.request({ method: 'POST', path: 'calls/webhooks', body: params, send: true }, options);
  }

  remove(id: string, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `calls/webhooks/${encodeURIComponent(id)}` }, options);
  }
}

/**
 * Voice and video. Your server starts calls and mints join tokens here; the app holds only the token and joins with the Calls
 * SDK. Needs an API key with the `calls` scope (or no scopes).
 */
export class Calls extends Resource {
  readonly webhooks = new CallWebhooks(this.http);

  /** Rings one person (`callee`) or several (`callees`) and returns the caller's token. People who are offline get a push. */
  start(params: StartCallParams, options?: RequestOptions): Promise<StartCallResult> {
    return this.http.request({ method: 'POST', path: 'calls', body: params, send: true }, options);
  }

  get(callId: string, options?: RequestOptions): Promise<CallRecord> {
    return this.http.request({ method: 'GET', path: `calls/${encodeURIComponent(callId)}` }, options);
  }

  /** Answers for `identity`. Returns that person's token. The call goes live on the first accept. */
  accept(callId: string, params: { identity: string }, options?: RequestOptions): Promise<StartCallResult> {
    return this.http.request({ method: 'POST', path: `calls/${encodeURIComponent(callId)}/accept`, body: params, send: true }, options);
  }

  decline(callId: string, params: { identity: string }, options?: RequestOptions): Promise<CallRecord> {
    return this.http.request({ method: 'POST', path: `calls/${encodeURIComponent(callId)}/decline`, body: params, send: true }, options);
  }

  /** The caller stops ringing before anyone answers. Only the caller can do this. */
  cancel(callId: string, params: { identity: string }, options?: RequestOptions): Promise<CallRecord> {
    return this.http.request({ method: 'POST', path: `calls/${encodeURIComponent(callId)}/cancel`, body: params, send: true }, options);
  }

  /** `identity` leaves. The call ends when nobody is left. */
  end(callId: string, params: { identity: string }, options?: RequestOptions): Promise<CallRecord> {
    return this.http.request({ method: 'POST', path: `calls/${encodeURIComponent(callId)}/end`, body: params, send: true }, options);
  }

  /** A room with no ringing: make it, then give each person a token from `token`. */
  createRoom(params: CreateRoomParams, options?: RequestOptions): Promise<CallRoom> {
    return this.http.request({ method: 'POST', path: 'calls/rooms', body: params, send: true }, options);
  }

  listRooms(params: ListRoomsParams = {}, options?: RequestOptions): Promise<{ rooms: CallRoom[] } & Dict> {
    return this.http.request({ method: 'GET', path: 'calls/rooms', query: { ...params } }, options);
  }

  getRoom(roomId: string, options?: RequestOptions): Promise<CallRoom> {
    return this.http.request({ method: 'GET', path: `calls/rooms/${encodeURIComponent(roomId)}` }, options);
  }

  /** Ends a room for everyone. Ending one that has already ended changes nothing. */
  endRoom(roomId: string, options?: RequestOptions): Promise<{ id: string; status: 'ENDED' }> {
    return this.http.request({ method: 'DELETE', path: `calls/rooms/${encodeURIComponent(roomId)}` }, options);
  }

  /** A join token for one person in one room. */
  token(params: CallTokenParams, options?: RequestOptions): Promise<CallToken> {
    return this.http.request({ method: 'POST', path: 'calls/tokens', body: params, send: true }, options);
  }
}
