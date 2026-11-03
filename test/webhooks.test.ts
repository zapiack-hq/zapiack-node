import { describe, expect, it } from 'vitest';
import { Zapiack, ZapiackSignatureError } from '../src';

const zapiack = new Zapiack({ apiKey: 'zpk_a_b', fetch: (async () => undefined) as never });
const body = '{"events":[{"type":"push.clicked","messageId":"msg_1"}]}';
const secret = 'whsec_vector_secret';
const NOW = 1730452443;

/** Signatures produced by Zapiack itself for this body and secret at this moment, for push and for WhatsApp alike. */
const FROM_ZAPIACK = 't=1730452443,v1=08b3799a4af0e9e382472df0b8dc1e94e67467e71191e6cd8696086a86f5e8a1';

describe('verifying a webhook', () => {
  it('accepts exactly what Zapiack signs, and returns the events', () => {
    const payload = zapiack.webhooks.verify(body, FROM_ZAPIACK, secret, { now: NOW });
    expect(payload).toEqual({ events: [{ type: 'push.clicked', messageId: 'msg_1' }] });
  });

  it('agrees with its own signer, so a handler can be tested without Zapiack', () => {
    expect(zapiack.webhooks.sign(secret, body, NOW)).toBe(FROM_ZAPIACK);
    const header = zapiack.webhooks.sign('another-secret', '{"a":1}', NOW);
    expect(zapiack.webhooks.verify('{"a":1}', header, 'another-secret', { now: NOW })).toEqual({ a: 1 });
  });

  it('takes the raw body as text or as bytes', () => {
    expect(zapiack.webhooks.verify(new TextEncoder().encode(body), FROM_ZAPIACK, secret, { now: NOW })).toHaveProperty('events');
    expect(zapiack.webhooks.verify(Buffer.from(body), FROM_ZAPIACK, secret, { now: NOW })).toHaveProperty('events');
  });

  it('refuses a body that was changed by even one character', () => {
    expect(() => zapiack.webhooks.verify(`${body} `, FROM_ZAPIACK, secret, { now: NOW })).toThrow(ZapiackSignatureError);
    expect(() => zapiack.webhooks.verify(body.replace('msg_1', 'msg_2'), FROM_ZAPIACK, secret, { now: NOW })).toThrow('does not match');
  });

  it('refuses another secret', () => {
    expect(() => zapiack.webhooks.verify(body, FROM_ZAPIACK, 'whsec_someone_else', { now: NOW })).toThrow('does not match');
  });

  it('refuses a missing or malformed header', () => {
    for (const header of [undefined, null, '', 'garbage', 't=1730452443', 'v1=abc', 't=abc,v1=08b3799a4af0e9e382472df0b8dc1e94e67467e71191e6cd8696086a86f5e8a1', `${FROM_ZAPIACK},extra=1`]) {
      expect(() => zapiack.webhooks.verify(body, header as string, secret, { now: NOW })).toThrow('missing or malformed');
    }
  });

  it('refuses a captured request replayed later, and a timestamp that cannot be moved', () => {
    expect(() => zapiack.webhooks.verify(body, FROM_ZAPIACK, secret, { now: NOW + 301 })).toThrow('too old');
    expect(() => zapiack.webhooks.verify(body, FROM_ZAPIACK, secret, { now: NOW - 301 })).toThrow('too old');
    expect(zapiack.webhooks.verify(body, FROM_ZAPIACK, secret, { now: NOW + 299 })).toBeDefined();
    const redated = FROM_ZAPIACK.replace('t=1730452443', `t=${NOW + 400}`);
    expect(() => zapiack.webhooks.verify(body, redated, secret, { now: NOW + 400 })).toThrow('does not match');
  });

  it('lets the tolerance be changed', () => {
    expect(zapiack.webhooks.verify(body, FROM_ZAPIACK, secret, { now: NOW + 1000, toleranceSeconds: 2000 })).toBeDefined();
    expect(() => zapiack.webhooks.verify(body, FROM_ZAPIACK, secret, { now: NOW + 10, toleranceSeconds: 5 })).toThrow('too old');
  });

  it('says so when a genuine request does not carry JSON', () => {
    const text = 'not json';
    expect(() => zapiack.webhooks.verify(text, zapiack.webhooks.sign(secret, text, NOW), secret, { now: NOW })).toThrow('not valid JSON');
  });

  it('is a signature error, with the stable code, that code can catch', () => {
    try {
      zapiack.webhooks.verify(body, 'nope', secret);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ZapiackSignatureError);
      expect(error).toMatchObject({ code: 'invalid_signature', status: 400, name: 'ZapiackSignatureError' });
    }
  });

  it('can be asked only whether a request is genuine', () => {
    expect(zapiack.webhooks.isValid(body, FROM_ZAPIACK, secret, { now: NOW })).toBe(true);
    expect(zapiack.webhooks.isValid(body, FROM_ZAPIACK, 'wrong', { now: NOW })).toBe(false);
    expect(zapiack.webhooks.isValid(body, undefined, secret)).toBe(false);
  });
});
