import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Zapiack, ZapiackConnectionError, ZapiackError } from '../src';

interface Seen {
  method: string;
  url: string;
  headers: IncomingMessage['headers'];
  body: string;
}

let server: Server;
let base: string;
let seen: Seen[] = [];
let script: Array<(res: ServerResponse, request: Seen) => void> = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const request: Seen = { method: req.method ?? '', url: req.url ?? '', headers: req.headers, body };
      seen.push(request);
      const handler = script[Math.min(seen.length - 1, script.length - 1)];
      if (handler) handler(res, request);
      else res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const reset = (...handlers: typeof script) => {
  seen = [];
  script = handlers;
};
const json = (status: number, payload: unknown, headers: Record<string, string> = {}) => (res: ServerResponse) => {
  res.writeHead(status, { 'content-type': 'application/json', ...headers }).end(JSON.stringify(payload));
};
const fast = (options: ConstructorParameters<typeof Zapiack>[0] = {}) => new Zapiack({ apiKey: 'zpk_wire1234_secret', baseUrl: base, sleep: async () => undefined, ...(options as object) });

describe('over a real connection', () => {
  it('sends the key, the JSON body and the identifying headers exactly as promised', async () => {
    reset(json(200, { message: 'ok', status: 'queued', queued: 1 }));
    const result = await fast().sms.send({ phone: '+2348012345678', country: 'NG', message: 'Hello' });

    expect(result).toEqual({ message: 'ok', status: 'queued', queued: 1 });
    const [request] = seen;
    expect(request?.method).toBe('POST');
    expect(request?.url).toBe('/v1/sms/send');
    expect(request?.headers['authorization']).toBe('Bearer zpk_wire1234_secret');
    expect(request?.headers['content-type']).toBe('application/json');
    expect(request?.headers['user-agent']).toMatch(/^zapiack-node\//);
    expect(request?.headers['idempotency-key']).toBeTruthy();
    expect(request?.headers['x-request-id']).toBeTruthy();
    expect(JSON.parse(request?.body ?? '')).toEqual({ phone: '+2348012345678', country: 'NG', message: 'Hello' });
  });

  it('repeats a send after a 503 with the very same idempotency key and request id, and succeeds', async () => {
    reset(json(503, { message: 'unavailable' }), json(502, { message: 'bad gateway' }), json(200, { messageId: 'm1', targetedDevices: 2, status: 'queued' }));
    const result = await fast().push.send({ target: { all: true }, title: 'Hi', body: 'There' });

    expect(result).toMatchObject({ messageId: 'm1' });
    expect(seen).toHaveLength(3);
    const keys = new Set(seen.map((s) => s.headers['idempotency-key']));
    const ids = new Set(seen.map((s) => s.headers['x-request-id']));
    expect(keys.size).toBe(1);
    expect(ids.size).toBe(1);
  });

  it('waits out a rate limit the server asks for and then succeeds', async () => {
    reset(json(429, { message: 'slow down' }, { 'retry-after': '0' }), json(200, { id: 'e1', status: 'SENT' }));
    expect(await fast().email.get('e1')).toMatchObject({ id: 'e1' });
    expect(seen).toHaveLength(2);
  });

  it('turns the server\'s answer into an error that says what happened', async () => {
    reset(json(402, { statusCode: 402, message: 'Insufficient credits. Please top up your account.', error: 'Payment Required' }));
    const error = await fast().sms.send({ phone: '+2348012345678', country: 'NG', message: 'Hi' }).catch((e) => e);

    expect(error).toBeInstanceOf(ZapiackError);
    expect(error).toMatchObject({ status: 402, code: 'insufficient_balance', message: 'Insufficient credits. Please top up your account.' });
    expect(error.requestId).toBe(seen[0]?.headers['x-request-id']);
  });

  it('reads the structured problems the push API reports', async () => {
    reset(json(400, { message: 'The push is not valid', errors: ['title is required', 'image must use https'] }));
    const error = await fast().push.send({ target: { all: true }, title: '', body: 'x' }).catch((e) => e);
    expect(error.details).toEqual(['title is required', 'image must use https']);
  });

  it('gives up on a server that never answers, with a timeout error', async () => {
    reset(() => undefined);
    const started = Date.now();
    const error = await fast({ timeout: 120, maxRetries: 0 }).email.get('e1').catch((e) => e);
    expect(error).toBeInstanceOf(ZapiackConnectionError);
    expect(error).toMatchObject({ code: 'timeout', status: 0 });
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('reports a connection that is refused', async () => {
    const closed = createServer();
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve));
    const port = (closed.address() as AddressInfo).port;
    await new Promise<void>((resolve) => closed.close(() => resolve()));

    const error = await new Zapiack({ apiKey: 'zpk_wire1234_secret', baseUrl: `http://127.0.0.1:${port}/v1`, maxRetries: 0 }).email.get('e1').catch((e) => e);
    expect(error).toBeInstanceOf(ZapiackConnectionError);
    expect(error).toMatchObject({ code: 'connection_error', status: 0 });
  });

  it('walks every page of a list against a real server, once per page', async () => {
    reset(
      json(200, { devices: [{ id: 'd1' }, { id: 'd2' }], meta: { total: 3, page: 1, pageSize: 2 } }),
      json(200, { devices: [{ id: 'd3' }], meta: { total: 3, page: 2, pageSize: 2 } }),
    );
    const ids: string[] = [];
    for await (const device of fast().push.devices.list({ pageSize: 2 })) ids.push(device.id);
    expect(ids).toEqual(['d1', 'd2', 'd3']);
    expect(seen.map((s) => s.url)).toEqual(['/v1/push/devices?pageSize=2&page=1', '/v1/push/devices?pageSize=2&page=2']);
  });

  it('answers a delete that returns nothing', async () => {
    reset((res) => res.writeHead(204).end());
    await expect(fast().email.contacts.remove('c1')).resolves.toBeUndefined();
  });
});
