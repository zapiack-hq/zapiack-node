import { describe, expect, it } from 'vitest';
import { client } from './helpers';

const BASE = 'https://api.zapiack.com/v1';

describe('every WhatsApp route the API offers', () => {
  const cases: Array<[string, (z: ReturnType<typeof client>['zapiack']) => Promise<unknown>, string, string, unknown?]> = [
    ['media.uploadFromUrl', (z) => z.whatsapp.media.uploadFromUrl({ url: 'https://x.test/a.jpg', filename: 'a.jpg' }), 'POST', 'whatsapp/media/url', { url: 'https://x.test/a.jpg', filename: 'a.jpg' }],
    ['media.get', (z) => z.whatsapp.media.get('m 1'), 'GET', 'whatsapp/media/m%201'],
    ['conversations.list', (z) => z.whatsapp.conversations.list({ status: 'OPEN', unread: true }), 'GET', 'whatsapp/conversations?status=OPEN&unread=true'],
    ['conversations.get', (z) => z.whatsapp.conversations.get('c1'), 'GET', 'whatsapp/conversations/c1'],
    ['conversations.messages', (z) => z.whatsapp.conversations.messages('c1', { before: 'm9', limit: 20 }), 'GET', 'whatsapp/conversations/c1/messages?before=m9&limit=20'],
    ['conversations.reply', (z) => z.whatsapp.conversations.reply('c1', { type: 'text', body: 'Hi' }), 'POST', 'whatsapp/conversations/c1/messages', { type: 'text', body: 'Hi' }],
    ['conversations.assign', (z) => z.whatsapp.conversations.assign('c1', null), 'POST', 'whatsapp/conversations/c1/assign', { userId: null }],
    ['conversations.markRead', (z) => z.whatsapp.conversations.markRead('c1'), 'POST', 'whatsapp/conversations/c1/read'],
    ['contacts.list', (z) => z.whatsapp.contacts.list({ optIn: true, search: 'ada' }), 'GET', 'whatsapp/contacts?optIn=true&search=ada'],
    ['templates.dismissCategoryChange', (z) => z.whatsapp.templates.dismissCategoryChange('t1'), 'POST', 'whatsapp/templates/t1/dismiss-category-change'],
    ['broadcasts.create', (z) => z.whatsapp.broadcasts.create({ name: 'Sale', numberId: 'n1', template: { name: 'sale', language: 'en' }, recipients: [{ phone: '+2348012345678' }] }), 'POST', 'whatsapp/broadcasts', { name: 'Sale', numberId: 'n1', template: { name: 'sale', language: 'en' }, recipients: [{ phone: '+2348012345678' }] }],
    ['broadcasts.list', (z) => z.whatsapp.broadcasts.list({ status: 'DRAFT' }), 'GET', 'whatsapp/broadcasts?status=DRAFT'],
    ['broadcasts.get', (z) => z.whatsapp.broadcasts.get('b1'), 'GET', 'whatsapp/broadcasts/b1'],
    ['broadcasts.addRecipients', (z) => z.whatsapp.broadcasts.addRecipients('b1', [{ phone: '+1', variables: ['x'] }]), 'POST', 'whatsapp/broadcasts/b1/recipients', { recipients: [{ phone: '+1', variables: ['x'] }] }],
    ['broadcasts.recipients', (z) => z.whatsapp.broadcasts.recipients('b1', { status: 'FAILED' }), 'GET', 'whatsapp/broadcasts/b1/recipients?status=FAILED'],
    ['broadcasts.check', (z) => z.whatsapp.broadcasts.check('b1'), 'POST', 'whatsapp/broadcasts/b1/check'],
    ['broadcasts.start now', (z) => z.whatsapp.broadcasts.start('b1'), 'POST', 'whatsapp/broadcasts/b1/start', {}],
    ['broadcasts.start later', (z) => z.whatsapp.broadcasts.start('b1', { scheduledAt: new Date('2026-12-01T09:00:00Z') }), 'POST', 'whatsapp/broadcasts/b1/start', { scheduledAt: '2026-12-01T09:00:00.000Z' }],
    ['broadcasts.pause', (z) => z.whatsapp.broadcasts.pause('b1'), 'POST', 'whatsapp/broadcasts/b1/pause'],
    ['broadcasts.resume', (z) => z.whatsapp.broadcasts.resume('b1'), 'POST', 'whatsapp/broadcasts/b1/resume'],
    ['broadcasts.cancel', (z) => z.whatsapp.broadcasts.cancel('b1'), 'POST', 'whatsapp/broadcasts/b1/cancel'],
    ['webhookEndpoints.create', (z) => z.whatsapp.webhookEndpoints.create({ url: 'https://x.test/h', events: ['message.received'] }), 'POST', 'whatsapp/webhook-endpoints', { url: 'https://x.test/h', events: ['message.received'] }],
    ['webhookEndpoints.list', (z) => z.whatsapp.webhookEndpoints.list(), 'GET', 'whatsapp/webhook-endpoints'],
    ['webhookEndpoints.eventTypes', (z) => z.whatsapp.webhookEndpoints.eventTypes(), 'GET', 'whatsapp/webhook-events'],
    ['webhookEndpoints.update', (z) => z.whatsapp.webhookEndpoints.update('w1', { events: ['a'] }), 'PATCH', 'whatsapp/webhook-endpoints/w1', { events: ['a'] }],
    ['webhookEndpoints.test', (z) => z.whatsapp.webhookEndpoints.test(), 'POST', 'whatsapp/webhook-endpoints/test'],
    ['webhookEndpoints.remove', (z) => z.whatsapp.webhookEndpoints.remove('w1'), 'DELETE', 'whatsapp/webhook-endpoints/w1'],
    ['webhookEndpoints.rotateSecret', (z) => z.whatsapp.webhookEndpoints.rotateSecret('w1'), 'POST', 'whatsapp/webhook-endpoints/w1/rotate-secret'],
    ['webhookEndpoints.enable', (z) => z.whatsapp.webhookEndpoints.enable('w1'), 'POST', 'whatsapp/webhook-endpoints/w1/enable'],
    ['webhookDeliveries.list', (z) => z.whatsapp.webhookDeliveries.list({ endpointId: 'w1' }), 'GET', 'whatsapp/webhook-deliveries?endpointId=w1'],
    ['webhookDeliveries.replay', (z) => z.whatsapp.webhookDeliveries.replay('d1'), 'POST', 'whatsapp/webhook-deliveries/d1/replay'],
  ];

  it.each(cases)('%s', async (_name, call, method, path, body) => {
    const { zapiack, calls } = client();
    await call(zapiack);
    expect(calls[0]?.method).toBe(method);
    expect(calls[0]?.url).toBe(`${BASE}/${path}`);
    if (body !== undefined) expect(calls[0]?.body).toEqual(body);
  });

  it('a conversation reply is a send: it carries an idempotency key, so a retry cannot send it twice', async () => {
    const { zapiack, calls } = client();
    await zapiack.whatsapp.conversations.reply('c1', { type: 'text', body: 'Hi' });
    expect(calls[0]?.headers['idempotency-key']).toBeTruthy();
  });
});

describe('file uploads', () => {
  it('sends a WhatsApp media file as multipart under the field "file", without forcing a JSON content type', async () => {
    const { zapiack, calls } = client();
    await zapiack.whatsapp.media.upload({ content: new TextEncoder().encode('png-bytes'), filename: 'a.png', mimeType: 'image/png' });
    const call = calls[0]!;
    expect(call.url).toBe(`${BASE}/whatsapp/media`);
    expect(call.headers['content-type']).toBeUndefined();
    const file = call.form?.get('file') as File;
    expect(file.name).toBe('a.png');
    expect(file.type).toBe('image/png');
    expect(await file.text()).toBe('png-bytes');
  });

  it('sends an email template image with its name', async () => {
    const { zapiack, calls } = client();
    await zapiack.email.templates.uploadAsset('t1', { content: new Blob(['x'], { type: 'image/gif' }), filename: 'logo.gif' }, { name: 'Logo' });
    expect(calls[0]?.url).toBe(`${BASE}/email/templates/t1/assets`);
    expect(calls[0]?.form?.get('name')).toBe('Logo');
    expect((calls[0]?.form?.get('file') as File).name).toBe('logo.gif');
  });
});

describe('every email template image route', () => {
  it.each([
    ['listAssets', (z: ReturnType<typeof client>['zapiack']) => z.email.templates.listAssets('t1'), 'GET', 'email/templates/t1/assets', undefined],
    ['addAssetUrl', (z: ReturnType<typeof client>['zapiack']) => z.email.templates.addAssetUrl('t1', { url: 'https://x.test/a.png', name: 'A' }), 'POST', 'email/templates/t1/assets/url', { url: 'https://x.test/a.png', name: 'A' }],
    ['removeAsset', (z: ReturnType<typeof client>['zapiack']) => z.email.templates.removeAsset('t1', 'a 1'), 'DELETE', 'email/templates/t1/assets/a%201', undefined],
  ])('%s', async (_n, call, method, path, body) => {
    const { zapiack, calls } = client();
    await call(zapiack);
    expect(calls[0]?.method).toBe(method);
    expect(calls[0]?.url).toBe(`${BASE}/${path}`);
    expect(calls[0]?.body).toEqual(body);
  });
});
