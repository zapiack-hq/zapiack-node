import { describe, expect, it } from 'vitest';
import { client } from './helpers';

describe('email', () => {
  it('sends to one address or several, and says what it sent', async () => {
    const { zapiack, calls } = client([{ body: { id: 'e1', status: 'QUEUED', to: ['a@x.test'], subject: 'Hi' } }]);
    const result = await zapiack.email.send({ from: 'me@shop.test', to: 'a@x.test', subject: 'Hi', html: '<p>Hello</p>' });
    expect(result).toMatchObject({ id: 'e1', status: 'QUEUED' });
    expect(calls[0]?.url).toBe('https://api.zapiack.com/v1/email/send');
    expect(calls[0]?.body).toEqual({ from: 'me@shop.test', to: ['a@x.test'], subject: 'Hi', html: '<p>Hello</p>' });

    await zapiack.email.send({ from: 'me@shop.test', to: ['a@x.test', 'b@x.test'], templateId: 't1', variables: { name: 'Ada' } });
    expect((calls[1]?.body as { to: string[] }).to).toEqual(['a@x.test', 'b@x.test']);
  });

  it('turns attachment bytes into base64, and leaves text that already is', async () => {
    const { zapiack, calls } = client();
    await zapiack.email.send({ from: 'a@x.test', to: 'b@x.test', subject: 's', text: 't', attachments: [{ filename: 'a.txt', content: new TextEncoder().encode('hello') }, { filename: 'b.txt', content: 'aGVsbG8=' }] });
    expect((calls[0]?.body as { attachments: unknown[] }).attachments).toEqual([{ filename: 'a.txt', content: 'aGVsbG8=' }, { filename: 'b.txt', content: 'aGVsbG8=' }]);
  });

  it('sends a batch, wrapping each email the same way', async () => {
    const { zapiack, calls } = client([{ body: { total: 2, succeeded: 2, failed: 0, results: [] } }]);
    await zapiack.email.sendBatch([{ from: 'a@x.test', to: 'b@x.test', subject: '1', text: 't' }, { from: 'a@x.test', to: ['c@x.test'], subject: '2', text: 't' }]);
    expect(calls[0]?.url).toBe('https://api.zapiack.com/v1/email/batch');
    expect((calls[0]?.body as { emails: Array<{ to: string[] }> }).emails.map((e) => e.to)).toEqual([['b@x.test'], ['c@x.test']]);
    expect(calls[0]?.headers['idempotency-key']).toBeTruthy();
  });

  it('reads and retries an email by id, escaping the id', async () => {
    const { zapiack, calls } = client();
    await zapiack.email.get('a/b c');
    await zapiack.email.retry('e1');
    expect(calls[0]?.url).toBe('https://api.zapiack.com/v1/email/a%2Fb%20c');
    expect(calls[1]).toMatchObject({ method: 'POST', url: 'https://api.zapiack.com/v1/email/e1/retry' });
  });

  it('manages contacts, segments, templates and domains at the paths the API serves them from', async () => {
    const { zapiack, calls } = client();
    await zapiack.email.contacts.create({ email: 'ada@x.test', firstName: 'Ada' });
    await zapiack.email.contacts.update('c1', { status: 'UNSUBSCRIBED' });
    await zapiack.email.contacts.unsubscribe('c1');
    await zapiack.email.contacts.remove('c1');
    await zapiack.email.segments.addContacts('s1', ['c1', 'c2']);
    await zapiack.email.segments.removeContacts('s1', ['c1']);
    await zapiack.email.templates.replaceContent('t1', '<p>hi</p>');
    await zapiack.email.domains.add('shop.test');
    await zapiack.email.domains.verify('d1');
    expect(calls.map((c) => `${c.method} ${c.url.replace('https://api.zapiack.com/v1/', '')}`)).toEqual([
      'POST email/contacts', 'PATCH email/contacts/c1', 'POST email/contacts/c1/unsubscribe', 'DELETE email/contacts/c1',
      'POST email/segments/s1/contacts', 'DELETE email/segments/s1/contacts', 'PUT email/templates/t1/content', 'POST email/domains', 'POST email/domains/d1/verify',
    ]);
    expect(calls[7]?.body).toEqual({ domain: 'shop.test' });
    expect(calls[4]?.body).toEqual({ contactIds: ['c1', 'c2'] });
  });
});

describe('sms', () => {
  it('sends one message or many to the routes the API serves them from', async () => {
    const { zapiack, calls } = client([{ body: { message: 'ok', status: 'queued', queued: 1 } }]);
    expect(await zapiack.sms.send({ phone: '+2348012345678', country: 'NG', message: 'Hi' })).toEqual({ message: 'ok', status: 'queued', queued: 1 });
    await zapiack.sms.sendBatch([{ phone: '+2348012345678', country: 'NG', message: 'a' }, { phone: '+2348087654321', country: 'NG', message: 'b' }]);
    expect(calls[0]?.url).toBe('https://api.zapiack.com/v1/sms/send');
    expect(calls[1]?.url).toBe('https://api.zapiack.com/v1/sms/send/batch');
    expect(Array.isArray(calls[1]?.body)).toBe(true);
    expect(calls[1]?.headers['idempotency-key']).toBeTruthy();
  });
});

describe('whatsapp', () => {
  it('sends a template or a text by setting the type for you', async () => {
    const { zapiack, calls } = client([{ body: { id: 'w1', status: 'queued' } }]);
    await zapiack.whatsapp.sendTemplate({ from: 'n1', to: '+2348012345678', template: { name: 'order_shipped', language: 'en', variables: ['ord_789'] } });
    await zapiack.whatsapp.sendText({ from: 'n1', to: '+2348012345678', body: 'Hello' });
    expect(calls[0]?.body).toEqual({ from: 'n1', to: '+2348012345678', type: 'template', template: { name: 'order_shipped', language: 'en', variables: ['ord_789'] } });
    expect(calls[1]?.body).toMatchObject({ type: 'text', body: 'Hello' });
    expect(calls[0]?.url).toBe('https://api.zapiack.com/v1/whatsapp/messages');
    expect(calls[0]?.headers['idempotency-key']).toBeTruthy();
  });

  it('reads a message, lists numbers, and manages templates and consent', async () => {
    const { zapiack, calls } = client();
    await zapiack.whatsapp.getMessage('w1');
    await zapiack.whatsapp.numbers();
    await zapiack.whatsapp.templates.list();
    await zapiack.whatsapp.templates.create({ name: 'a', language: 'en', category: 'UTILITY', components: [] });
    await zapiack.whatsapp.templates.remove('t1');
    await zapiack.whatsapp.contacts.optIn({ phone: '+2348012345678' });
    await zapiack.whatsapp.contacts.optOut({ phone: '+2348012345678' });
    expect(calls.map((c) => `${c.method} ${c.url.replace('https://api.zapiack.com/v1/whatsapp/', '')}`)).toEqual([
      'GET messages/w1', 'GET numbers', 'GET templates', 'POST templates', 'DELETE templates/t1', 'POST contacts/opt-in', 'POST contacts/opt-out',
    ]);
  });
});

describe('push', () => {
  it('sends to an audience and says who it will reach', async () => {
    const { zapiack, calls } = client([{ body: { messageId: 'm1', targetedDevices: 3, status: 'queued' } }]);
    const result = await zapiack.push.send({ target: { externalUserIds: ['user_123'] }, title: 'Order shipped', body: 'Tap to track', link: { app: 'myshop://orders/1' }, image: 'https://cdn.shop.test/a.jpg' });
    expect(result).toEqual({ messageId: 'm1', targetedDevices: 3, status: 'queued' });
    expect(calls[0]?.url).toBe('https://api.zapiack.com/v1/push/messages');
    expect(calls[0]?.body).toMatchObject({ target: { externalUserIds: ['user_123'] }, image: 'https://cdn.shop.test/a.jpg' });
    expect(calls[0]?.headers['idempotency-key']).toBeTruthy();
  });

  it('schedules a send from a date or a string, and names the app when asked', async () => {
    const { zapiack, calls } = client([{ body: { messageId: 'm1', targetedDevices: 1, status: 'scheduled' } }]);
    await zapiack.push.send({ target: { all: true }, title: 'T', body: 'B', scheduledAt: new Date('2026-12-01T09:00:00Z'), appId: 'app1' });
    await zapiack.push.send({ target: { all: true }, title: 'T', body: 'B', scheduledAt: '2026-12-01T09:00:00+01:00' });
    expect(calls[0]?.body).toMatchObject({ scheduledAt: '2026-12-01T09:00:00.000Z', appId: 'app1' });
    expect(calls[1]?.body).toMatchObject({ scheduledAt: '2026-12-01T09:00:00+01:00' });
    expect(calls[1]?.body).not.toHaveProperty('appId');
  });

  it('reads, cancels and reschedules a message', async () => {
    const { zapiack, calls } = client();
    await zapiack.push.messages.get('m1');
    await zapiack.push.messages.cancel('m1');
    await zapiack.push.messages.reschedule('m1', new Date('2026-12-02T10:00:00Z'));
    await zapiack.push.messages.funnel('m1');
    expect(calls.map((c) => `${c.method} ${c.url.replace('https://api.zapiack.com/v1/push/', '')}`)).toEqual(['GET messages/m1', 'DELETE messages/m1', 'PATCH messages/m1', 'GET messages/m1/funnel']);
    expect(calls[2]?.body).toEqual({ scheduledAt: '2026-12-02T10:00:00.000Z' });
  });

  it('merges tags and moves a device to a user, keeping the app out of the body', async () => {
    const { zapiack, calls } = client();
    await zapiack.push.devices.update('d1', { externalUserId: 'user_9', tags: { plan: 'pro' }, appId: 'app1' });
    await zapiack.push.devices.remove('d1', { appId: 'app1' });
    expect(calls[0]).toMatchObject({ method: 'PATCH', url: 'https://api.zapiack.com/v1/push/devices/d1?appId=app1', body: { externalUserId: 'user_9', tags: { plan: 'pro' } } });
    expect(calls[1]).toMatchObject({ method: 'DELETE', url: 'https://api.zapiack.com/v1/push/devices/d1?appId=app1' });
  });
});

describe('push: everything a platform needs', () => {
  const route = (c: { method: string; url: string }) => `${c.method} ${c.url.replace('https://api.zapiack.com/v1/push/', '')}`;

  it('sends to a segment and manages its people', async () => {
    const { zapiack, calls } = client();
    await zapiack.push.send({ target: { segmentId: 's1' }, title: 'T', body: 'B' });
    await zapiack.push.segments.list({ appId: 'a1' });
    await zapiack.push.segments.create({ name: 'VIP', tags: { plan: 'pro' } });
    await zapiack.push.segments.update('s1', { name: 'Gold', appId: 'a1' });
    await zapiack.push.segments.addMembers('s1', ['u1', 'u2']);
    await zapiack.push.segments.removeMembers('s1', ['u1']);
    await zapiack.push.segments.remove('s1');
    expect(calls[0]?.body).toMatchObject({ target: { segmentId: 's1' } });
    expect(calls.slice(1).map(route)).toEqual(['GET segments?appId=a1', 'POST segments', 'PATCH segments/s1?appId=a1', 'POST segments/s1/members', 'POST segments/s1/members/remove', 'DELETE segments/s1']);
    expect(calls[3]?.body).toEqual({ name: 'Gold' });
    expect(calls[4]?.body).toEqual({ externalUserIds: ['u1', 'u2'] });
  });

  it('retries, reads results and asks who an audience reaches', async () => {
    const { zapiack, calls } = client();
    await zapiack.push.messages.retry('m1', { deliveryIds: ['d1'] });
    await zapiack.push.messages.metrics('m1');
    await zapiack.push.metrics({ from: new Date('2026-10-01T00:00:00Z'), tz: 'Africa/Lagos', platform: 'ios' });
    await zapiack.push.reachable({ target: { all: true }, platforms: ['android'] });
    expect(calls.map(route)).toEqual(['POST messages/m1/retry', 'GET messages/m1/metrics', 'GET metrics?from=2026-10-01T00%3A00%3A00.000Z&tz=Africa%2FLagos&platform=ios', 'POST reachable']);
  });

  it('sets up apps, their keys and webhook endpoints', async () => {
    const { zapiack, calls } = client();
    await zapiack.push.apps.create({ name: 'Shop', iosBundleId: 'com.shop' });
    await zapiack.push.apps.credentials.fcm('a1', { serviceAccount: '{}' });
    await zapiack.push.apps.credentials.validate('a1', 'c1');
    await zapiack.push.webhooks.create({ url: 'https://x.test/h', events: ['push.sent', 'push.failed'] });
    await zapiack.push.webhooks.rotateSecret('w1');
    await zapiack.push.webhooks.test('w1');
    expect(calls.map(route)).toEqual(['POST apps', 'PUT apps/a1/credentials/fcm', 'POST apps/a1/credentials/c1/validate', 'POST webhooks', 'POST webhooks/w1/secret', 'POST webhooks/w1/test']);
  });
});

describe('walking every page', () => {
  const pageOf = (items: unknown[], page: number, total: number, pageSize: number, key: string) => ({ status: 200, body: { [key]: items, meta: { total, page, pageSize } } });

  it('gives the first page, and from it the next', async () => {
    const { zapiack, calls } = client([pageOf([{ id: 'm1' }, { id: 'm2' }], 1, 3, 2, 'messages'), pageOf([{ id: 'm3' }], 2, 3, 2, 'messages')]);
    const first = await zapiack.push.messages.list({ pageSize: 2 });
    expect(first.data.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(first.meta).toEqual({ total: 3, page: 1, pageSize: 2, totalPages: 2 });
    expect(first.hasNextPage()).toBe(true);

    const second = await first.nextPage();
    expect(second.data.map((m) => m.id)).toEqual(['m3']);
    expect(second.hasNextPage()).toBe(false);
    expect(() => second.nextPage()).toThrow('no next page');
    expect(calls[1]?.url).toContain('page=2');
  });

  it('walks every item across every page with for await, asking for each page once', async () => {
    const { zapiack, calls } = client([pageOf([{ id: 'd1' }, { id: 'd2' }], 1, 5, 2, 'devices'), pageOf([{ id: 'd3' }, { id: 'd4' }], 2, 5, 2, 'devices'), pageOf([{ id: 'd5' }], 3, 5, 2, 'devices')]);
    const seen: string[] = [];
    for await (const device of zapiack.push.devices.list({ pageSize: 2 })) seen.push(device.id);
    expect(seen).toEqual(['d1', 'd2', 'd3', 'd4', 'd5']);
    expect(calls).toHaveLength(3);
  });

  it('reads the contacts list, which counts pages by limit', async () => {
    const { zapiack } = client([{ body: { data: [{ id: 'c1' }, { id: 'c2' }], meta: { page: 1, limit: 2, total: 3, totalPages: 2 } } }, { body: { data: [{ id: 'c3' }], meta: { page: 2, limit: 2, total: 3, totalPages: 2 } } }]);
    const seen: string[] = [];
    for await (const contact of zapiack.email.contacts.list({ limit: 2 })) seen.push(contact.id);
    expect(seen).toEqual(['c1', 'c2', 'c3']);
  });

  it('is an empty page, not an error, when there is nothing', async () => {
    const { zapiack } = client([pageOf([], 1, 0, 20, 'messages')]);
    const page = await zapiack.push.messages.list();
    expect(page.data).toEqual([]);
    expect(page.hasNextPage()).toBe(false);
    const seen: unknown[] = [];
    for await (const m of zapiack.push.messages.list()) seen.push(m);
    expect(seen).toEqual([]);
  });
});
