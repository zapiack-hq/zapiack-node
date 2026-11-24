import { describe, expect, it } from 'vitest';
import { client } from './helpers';

const BASE = 'https://api.zapiack.com/v1';

describe('calls and realtime routes', () => {
  const cases: Array<[string, (z: ReturnType<typeof client>['zapiack']) => Promise<unknown>, string, string, unknown?]> = [
    ['calls.start', (z) => z.calls.start({ caller: 'ada', callees: ['bola', 'lee'], mediaKind: 'video' }), 'POST', 'calls', { caller: 'ada', callees: ['bola', 'lee'], mediaKind: 'video' }],
    ['calls.get', (z) => z.calls.get('c 1'), 'GET', 'calls/c%201'],
    ['calls.accept', (z) => z.calls.accept('c1', { identity: 'bola' }), 'POST', 'calls/c1/accept', { identity: 'bola' }],
    ['calls.decline', (z) => z.calls.decline('c1', { identity: 'bola' }), 'POST', 'calls/c1/decline', { identity: 'bola' }],
    ['calls.cancel', (z) => z.calls.cancel('c1', { identity: 'ada' }), 'POST', 'calls/c1/cancel', { identity: 'ada' }],
    ['calls.end', (z) => z.calls.end('c1', { identity: 'ada' }), 'POST', 'calls/c1/end', { identity: 'ada' }],
    ['calls.createRoom', (z) => z.calls.createRoom({ name: 'Standup', mode: 'group' }), 'POST', 'calls/rooms', { name: 'Standup', mode: 'group' }],
    ['calls.listRooms', (z) => z.calls.listRooms({ status: 'ACTIVE', page: 2 }), 'GET', 'calls/rooms?status=ACTIVE&page=2'],
    ['calls.getRoom', (z) => z.calls.getRoom('r1'), 'GET', 'calls/rooms/r1'],
    ['calls.endRoom', (z) => z.calls.endRoom('r1'), 'DELETE', 'calls/rooms/r1'],
    ['calls.token', (z) => z.calls.token({ roomId: 'r1', identity: 'ada', role: 'host' }), 'POST', 'calls/tokens', { roomId: 'r1', identity: 'ada', role: 'host' }],
    ['calls.webhooks.list', (z) => z.calls.webhooks.list(), 'GET', 'calls/webhooks'],
    ['calls.webhooks.create', (z) => z.calls.webhooks.create({ url: 'https://x.test/h', events: ['call.ended'] }), 'POST', 'calls/webhooks', { url: 'https://x.test/h', events: ['call.ended'] }],
    ['calls.webhooks.remove', (z) => z.calls.webhooks.remove('w1'), 'DELETE', 'calls/webhooks/w1'],
    ['realtime.token', (z) => z.realtime.token({ userId: 'ada', capabilities: { 'chat:*': ['subscribe', 'publish'] } }), 'POST', 'realtime/tokens', { userId: 'ada', capabilities: { 'chat:*': ['subscribe', 'publish'] } }],
    ['realtime.publish', (z) => z.realtime.publish('chat:room 1', { event: 'hi', data: { a: 1 }, persist: true }), 'POST', 'realtime/channels/chat%3Aroom%201/publish', { event: 'hi', data: { a: 1 }, persist: true }],
    ['realtime.publishBatch', (z) => z.realtime.publishBatch([{ channel: 'a', data: 1 }]), 'POST', 'realtime/publish/batch', { events: [{ channel: 'a', data: 1 }] }],
    ['realtime.history', (z) => z.realtime.history('chat:1', { limit: 20, before: 'm9' }), 'GET', 'realtime/channels/chat%3A1/history?limit=20&before=m9'],
    ['realtime.presence', (z) => z.realtime.presence('chat:1'), 'GET', 'realtime/channels/chat%3A1/presence'],
    ['realtime.channels', (z) => z.realtime.channels({ search: 'chat' }), 'GET', 'realtime/channels?search=chat'],
    ['realtime.disconnectConnection', (z) => z.realtime.disconnectConnection('conn1'), 'POST', 'realtime/connections/conn1/disconnect'],
    ['realtime.disconnectUser', (z) => z.realtime.disconnectUser('ada'), 'POST', 'realtime/users/ada/disconnect'],
  ];

  it.each(cases)('%s', async (_name, call, method, path, body) => {
    const { zapiack, calls } = client();
    await call(zapiack);
    expect(calls[0]?.method).toBe(method);
    expect(calls[0]?.url).toBe(`${BASE}/${path}`);
    if (body !== undefined) expect(calls[0]?.body).toEqual(body);
  });
});
