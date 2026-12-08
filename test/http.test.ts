import { describe, expect, it } from 'vitest';
import { isZapiackError, ZapiackConnectionError, ZapiackError } from '../src';
import { backoffMs, parseRetryAfter } from '../src/http';
import { client } from './helpers';

const send = (z: ReturnType<typeof client>['zapiack'], opts?: Parameters<typeof z.sms.send>[1]) => z.sms.send({ phone: '+2348012345678', country: 'NG', message: 'hi' }, opts);

describe('every request', () => {
  it('goes to the API with the key, a user agent and a request id of its own', async () => {
    const { zapiack, calls } = client([{ body: { status: 'queued' } }]);
    await send(zapiack);

    expect(calls[0]?.url).toBe('https://api.zapiack.com/v1/sms/send');
    expect(calls[0]?.method).toBe('POST');
    expect(calls[0]?.headers['authorization']).toBe('Bearer zpk_abc12345_secret');
    expect(calls[0]?.headers['user-agent']).toMatch(/^zapiack-node\/\d+\.\d+\.\d+ node\/\d+/);
    expect(calls[0]?.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls[0]?.headers['content-type']).toBe('application/json');
    expect(calls[0]?.body).toEqual({ phone: '+2348012345678', country: 'NG', message: 'hi' });
  });

  it('can be pointed elsewhere and told what app it is part of', async () => {
    const { zapiack, calls } = client([{ body: {} }], { baseUrl: 'https://sandbox.example.test/v1/', appInfo: 'my-shop/2.1.0' });
    await send(zapiack);
    expect(calls[0]?.url).toBe('https://sandbox.example.test/v1/sms/send');
    expect(calls[0]?.headers['user-agent']).toMatch(/ my-shop\/2\.1\.0$/);
  });

  it('sends a read without a body or a content type, and leaves out empty query values', async () => {
    const { zapiack, calls } = client([{ body: { data: [], meta: { total: 0, page: 1, limit: 20 } } }]);
    await zapiack.email.contacts.list({ search: '', status: 'SUBSCRIBED' });
    expect(calls[0]?.url).toBe('https://api.zapiack.com/v1/email/contacts?status=SUBSCRIBED&page=1');
    expect(calls[0]?.headers['content-type']).toBeUndefined();
  });
});

describe('sending', () => {
  it('gets an idempotency key of its own, which makes it safe to repeat', async () => {
    const { zapiack, calls } = client();
    await send(zapiack);
    await send(zapiack);
    expect(calls[0]?.headers['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls[0]?.headers['idempotency-key']).not.toBe(calls[1]?.headers['idempotency-key']);
  });

  it('uses the key it was given, so a repeat from your own code is recognised', async () => {
    const { zapiack, calls } = client();
    await send(zapiack, { idempotencyKey: 'order-42' });
    expect(calls[0]?.headers['idempotency-key']).toBe('order-42');
  });

  it('is repeated after a failure with the same key and the same request id, so it can only happen once', async () => {
    const { zapiack, calls } = client([{ status: 503, body: { message: 'down' } }, { status: 200, body: { status: 'queued' } }]);
    await expect(send(zapiack)).resolves.toMatchObject({ status: 'queued' });

    expect(calls).toHaveLength(2);
    expect(calls[1]?.headers['idempotency-key']).toBe(calls[0]?.headers['idempotency-key']);
    expect(calls[1]?.headers['x-request-id']).toBe(calls[0]?.headers['x-request-id']);
  });
});

describe('retrying', () => {
  it('retries a read after a server error, a rate limit or a network failure, up to twice', async () => {
    const { zapiack, calls, sleeps } = client([{ status: 502 }, { status: 429 }, { body: { id: 'e1', status: 'sent' } }]);
    await expect(zapiack.email.get('e1')).resolves.toMatchObject({ id: 'e1' });
    expect(calls).toHaveLength(3);
    expect(sleeps).toHaveLength(2);

    const net = client([new Error('socket hang up'), { body: { id: 'e1' } }]);
    await expect(net.zapiack.email.get('e1')).resolves.toMatchObject({ id: 'e1' });
    expect(net.calls).toHaveLength(2);
  });

  it('gives up after the retries and says what went wrong', async () => {
    const { zapiack, calls } = client([{ status: 503, body: { message: 'unavailable' } }]);
    const error = await zapiack.email.get('e1').catch((e) => e);
    expect(calls).toHaveLength(3);
    expect(error).toBeInstanceOf(ZapiackError);
    expect(error).toMatchObject({ status: 503, code: 'server_error' });
  });

  it('does not repeat a write that has no idempotency key, since that could do it twice', async () => {
    const { zapiack, calls } = client([{ status: 503 }, { body: { id: 'c1' } }]);
    await expect(zapiack.email.contacts.create({ email: 'ada@example.com' })).rejects.toMatchObject({ status: 503 });
    expect(calls).toHaveLength(1);
  });

  it('repeats a write once it carries a key of its own', async () => {
    const { zapiack, calls } = client([{ status: 503 }, { body: { id: 'c1' } }]);
    await expect(zapiack.email.contacts.create({ email: 'ada@example.com' }, { idempotencyKey: 'contact-ada' })).resolves.toMatchObject({ id: 'c1' });
    expect(calls).toHaveLength(2);
  });

  it('does not retry a request that was simply wrong', async () => {
    for (const status of [400, 401, 402, 403, 404, 409, 422]) {
      const { zapiack, calls } = client([{ status, body: { message: 'no' } }]);
      await expect(zapiack.email.get('e1')).rejects.toMatchObject({ status });
      expect(calls).toHaveLength(1);
    }
  });

  it('waits at least as long as the API asked', async () => {
    const { zapiack, sleeps } = client([{ status: 429, headers: { 'retry-after': '7' } }, { body: {} }]);
    await zapiack.email.get('e1');
    expect(sleeps[0]).toBeGreaterThanOrEqual(7000);
  });

  it('does not wait out a long pause: it reports the rate limit with how long to wait', async () => {
    const { zapiack, calls } = client([{ status: 429, headers: { 'retry-after': '120' }, body: { message: 'slow down' } }]);
    const error = await zapiack.email.get('e1').catch((e) => e);
    expect(calls).toHaveLength(1);
    expect(error).toMatchObject({ code: 'rate_limited', status: 429, retryAfter: 120 });
  });

  it('can be told to retry more, less or not at all', async () => {
    const none = client([{ status: 503 }], { maxRetries: 0 });
    await expect(none.zapiack.email.get('e1')).rejects.toBeDefined();
    expect(none.calls).toHaveLength(1);

    const more = client([{ status: 503 }], { maxRetries: 4 });
    await expect(more.zapiack.email.get('e1')).rejects.toBeDefined();
    expect(more.calls).toHaveLength(5);

    const perCall = client([{ status: 503 }]);
    await expect(perCall.zapiack.email.get('e1', { maxRetries: 1 })).rejects.toBeDefined();
    expect(perCall.calls).toHaveLength(2);
  });

  it('backs off by doubling with a little jitter, and never past eight seconds', () => {
    expect([0, 1, 2, 3].map((n) => backoffMs(n, undefined, () => 0.5))).toEqual([500, 1000, 2000, 4000]);
    expect(backoffMs(10, undefined, () => 0.5)).toBe(8000);
    expect(backoffMs(0, undefined, () => 0)).toBe(375);
    expect(backoffMs(0, undefined, () => 1)).toBe(625);
    expect(backoffMs(0, 3, () => 0.5)).toBe(3000);
  });

  it('reads Retry-After as seconds or as a date', () => {
    expect(parseRetryAfter('30')).toBe(30);
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter('Wed, 01 Nov 2026 10:00:30 GMT', Date.parse('Wed, 01 Nov 2026 10:00:00 GMT'))).toBe(30);
    expect(parseRetryAfter('soon')).toBeUndefined();
  });
});

describe('errors', () => {
  const failing = async (status: number, body?: unknown) => client([{ status, body }], { maxRetries: 0 }).zapiack.email.get('e1').catch((e) => e);

  it('carry the status, a stable code, the request id and what the API said', async () => {
    const error = await failing(400, { statusCode: 400, message: ['to must be an email', 'from is required'], error: 'Bad Request' });
    expect(isZapiackError(error)).toBe(true);
    expect(error).toMatchObject({ status: 400, code: 'invalid_request', name: 'ZapiackError' });
    expect(error.message).toBe('to must be an email; from is required');
    expect(error.details).toEqual(['to must be an email', 'from is required']);
    expect(error.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('name the same code for the same problem, whatever generic name the server used', async () => {
    const cases: Array<[number, string, string]> = [
      [400, 'Bad Request', 'invalid_request'], [401, 'Unauthorized', 'authentication_failed'], [402, 'Payment Required', 'insufficient_balance'],
      [403, 'Forbidden', 'permission_denied'], [404, 'Not Found', 'not_found'], [409, 'Conflict', 'conflict'],
      [422, 'Unprocessable Entity', 'unprocessable'], [429, 'Too Many Requests', 'rate_limited'],
      [500, 'Internal Server Error', 'server_error'], [502, 'Bad Gateway', 'server_error'], [503, 'Service Unavailable', 'server_error'],
    ];
    for (const [status, name, code] of cases) {
      expect((await failing(status, { statusCode: status, message: 'x', error: name })).code).toBe(code);
      expect((await failing(status, { message: 'x' })).code).toBe(code);
    }
  });

  it('keep a code the API chose for itself, in lower case', async () => {
    expect((await failing(409, { message: 'Sends are paused', error: 'credential_invalid' })).code).toBe('credential_invalid');
    expect((await failing(402, { message: 'Limit', error: 'OverageCapReached' })).code).toBe('overage_cap_reached');
    expect((await failing(422, { message: 'x', error: 'no_credentials' })).code).toBe('no_credentials');
  });

  it('tell a RTC pilot refusal apart from other 403s', async () => {
    const e = await failing(403, { statusCode: 403, code: 'CALLS_PILOT_ACCESS_REQUIRED', error: 'CALLS_PILOT_ACCESS_REQUIRED', message: 'RTC is in pilot beta.' });
    expect(e.status).toBe(403);
    expect(e.code).toBe('calls_pilot_access_required');
    expect((await failing(403, { message: 'No', error: 'Forbidden' })).code).toBe('permission_denied');
  });

  it('read the API\'s list of problems when it sends one', async () => {
    const error = await failing(400, { message: 'The push is not valid', errors: ['title is required', 'body is required'] });
    expect(error.message).toBe('The push is not valid');
    expect(error.details).toEqual(['title is required', 'body is required']);
  });

  it('still say something useful when the answer was not JSON or was empty', async () => {
    expect((await failing(500)).message).toBe('The request failed with status 500');
    const html = client([{ status: 502 }], { maxRetries: 0 });
    expect(await html.zapiack.email.get('e').catch((e) => e)).toMatchObject({ status: 502, code: 'server_error' });
  });

  it('are connection errors, with status 0, when there was no answer', async () => {
    const { zapiack } = client([new Error('ECONNRESET')], { maxRetries: 0 });
    const error = await zapiack.email.get('e1').catch((e) => e);
    expect(error).toBeInstanceOf(ZapiackConnectionError);
    expect(error).toMatchObject({ status: 0, code: 'connection_error' });
  });
});

describe('timeouts and cancelling', () => {
  const hanging = ((_url: string, init: { signal: AbortSignal }) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;

  it('give up on a request that does not answer in time', async () => {
    const { Zapiack } = await import('../src');
    const z = new Zapiack({ apiKey: 'zpk_a_b', fetch: hanging, timeout: 30, maxRetries: 0 });
    const error = await z.email.get('e1').catch((e) => e);
    expect(error).toBeInstanceOf(ZapiackConnectionError);
    expect(error).toMatchObject({ code: 'timeout', status: 0 });
    expect(error.message).toContain('30 ms');
  });

  it('can be set for one call, and tried again when the call is safe to repeat', async () => {
    const { Zapiack } = await import('../src');
    let calls = 0;
    const slowThenFast = ((_u: string, init: { signal: AbortSignal }) => {
      calls++;
      if (calls === 1) return new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
      return Promise.resolve({ ok: true, status: 200, headers: { get: () => null }, text: async () => '{"id":"e1"}' });
    }) as unknown as typeof fetch;
    const z = new Zapiack({ apiKey: 'zpk_a_b', fetch: slowThenFast, sleep: async () => undefined });
    await expect(z.email.get('e1', { timeout: 25 })).resolves.toMatchObject({ id: 'e1' });
    expect(calls).toBe(2);
  });

  it('stop at once when the caller cancels, without retrying', async () => {
    const { Zapiack } = await import('../src');
    const controller = new AbortController();
    const z = new Zapiack({ apiKey: 'zpk_a_b', fetch: hanging, timeout: 5000, sleep: async () => undefined });
    const pending = z.email.get('e1', { signal: controller.signal }).catch((e) => e);
    controller.abort();
    const error = await pending;
    expect(error).toBeInstanceOf(ZapiackConnectionError);
    expect(error.message).toContain('cancelled');
  });
});
