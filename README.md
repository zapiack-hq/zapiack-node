# @zapiack/node

The official Zapiack SDK for Node.js. Send email, SMS and push notifications from one client.

```bash
npm install @zapiack/node
```

Requires Node.js 18 or later. Written in TypeScript; the types ship with the package.

## Quickstart

```ts
import { Zapiack } from '@zapiack/node';

const zapiack = new Zapiack(process.env.ZAPIACK_API_KEY);

await zapiack.email.send({
  from: 'orders@myshop.com',
  to: 'ada@example.com',
  subject: 'Your order has shipped',
  html: '<p>It is on its way.</p>',
});

await zapiack.sms.send({ phone: '+2348012345678', country: 'NG', message: 'Your order has shipped' });

await zapiack.push.send({
  target: { externalUserIds: ['user_123'] },
  title: 'Your order has shipped',
  body: 'Tap to track it',
  link: { app: 'myshop://orders/ord_789' },
});
```

Create a secret API key in the dashboard under **Project → API Keys**. Keep it on your server: the client refuses to start with
a public app key, and refuses a secret key inside a browser bundle.

## What it does for you

- **Safe retries.** A failed request is retried up to twice, with backoff, on network errors, `429` and `5xx`, honouring
  `Retry-After`. Only requests that cannot happen twice are retried: reads, and sends, which carry an idempotency key.
- **Idempotent sends.** Every send gets an `Idempotency-Key` automatically, so a retried send never goes out twice. Pass your own
  to make a repeat from your code safe too: `zapiack.sms.send(params, { idempotencyKey: 'order-42' })`.
- **Typed errors.** Every failure is a `ZapiackError` with a stable `code`, the HTTP `status` and a `requestId`.
- **Timeouts.** 30 seconds by default, per client or per call.
- **Pagination.** List calls return the first page, and can be walked with `for await`.
- **Webhook verification.** One call checks the signature and reads the body.

## Email

```ts
await zapiack.email.send({ from, to: ['a@x.com', 'b@x.com'], templateId: 'tpl_1', variables: { name: 'Ada' } });
await zapiack.email.sendBatch([{ from, to: 'a@x.com', subject, html }, { from, to: 'b@x.com', subject, html }]);
const status = await zapiack.email.get(id);

await zapiack.email.contacts.create({ email: 'ada@example.com', firstName: 'Ada' });
for await (const contact of zapiack.email.contacts.list({ status: 'SUBSCRIBED' })) console.log(contact.email);

await zapiack.email.domains.add('myshop.com');

await zapiack.email.templates.uploadAsset(templateId, { content: logoBytes, filename: 'logo.png', mimeType: 'image/png' });
```

Attachments take bytes or base64: `attachments: [{ filename: 'invoice.pdf', content: pdfBuffer }]`.

## SMS

```ts
await zapiack.sms.send({ phone: '+2348012345678', country: 'NG', message: 'Hello' });
await zapiack.sms.sendBatch([{ phone, country: 'NG', message: 'a' }, { phone: other, country: 'NG', message: 'b' }]);
```

## Push notifications

Send to a device, a user, everyone with certain tags, or everyone:

```ts
const sent = await zapiack.push.send({
  target: { tags: { plan: 'pro' } },
  title: 'New in Pro',
  body: 'See what is new',
  image: 'https://cdn.myshop.com/launch.jpg',
  actions: [{ id: 'open', title: 'Open', event: 'launch_opened', link: { app: 'myshop://launch' } }],
  tracking: { windowMinutes: 60, screens: true, goal: 'upgrade_completed' },
  scheduledAt: '2026-12-01T09:00:00+01:00',
});

await zapiack.push.messages.reschedule(sent.messageId, '2026-12-02T09:00:00+01:00');
await zapiack.push.messages.cancel(sent.messageId);

const funnel = await zapiack.push.messages.funnel(sent.messageId);
```

A scheduled push works out who it reaches when its time comes. It can be cancelled or moved while it is still scheduled, and not
after it has started going out.

Device-side registration and click tracking are done by the client SDKs inside your app.

### Push templates

Design once, in the dashboard or from code, then send with the id:

```ts
await zapiack.push.send({
  templateId: process.env.ORDER_PUSH_TEMPLATE_ID!,
  variables: { name: 'Ada', orderId: '1042' },
  target: { externalUserIds: ['user_123'] },
});
```

Your code can design them too. The `PushDesign` type describes every part:

```ts
const template = await zapiack.push.templates.create({
  name: 'Order shipped',
  design: {
    version: 1,
    background: '#111113',
    elements: [
      { id: 'title', type: 'title', text: 'On its way, {{name}}' },
      { id: 'body', type: 'body', text: 'Order {{orderId}} has shipped' },
      { id: 'track', type: 'button', label: 'Track order', link: 'https://myshop.com/orders/{{orderId}}' },
    ],
  },
});
```

It appears in the dashboard as a draft; publish it there, or pass `publish: true`.

## Realtime and Calls

> **Pilot beta.** RTC is in pilot beta, so your account needs access first: request it in the Zapiack dashboard under **RTC**. Until you are approved, creating a room, starting a call or minting a token fails with HTTP 403 and the error code `calls_pilot_access_required`.

Your server mints tokens and starts calls; the app holds only the token.

```ts
// A token for the Realtime SDK in your app
const { token } = await zapiack.realtime.token({ userId: 'ada', capabilities: { 'chat:*': ['subscribe', 'publish', 'presence'] } });

// Send a message into a channel from your server, and keep it in history
await zapiack.realtime.publish('orders:1042', { event: 'shipped', data: { eta: '2 days' }, persist: true });

// Ring two people. Everyone who answers joins the same room.
const call = await zapiack.calls.start({ caller: 'ada', callees: ['bola', 'lee'], mediaKind: 'video' });

// Or make a room yourself and give each person a token
const room = await zapiack.calls.createRoom({ name: 'Standup', mode: 'group' });
const join = await zapiack.calls.token({ roomId: room.id, identity: 'ada', role: 'host' });
```

The API key needs the `realtime` or `calls` scope (or no scopes at all).

## Webhooks

Pass the **raw** request body, the `Zapiack-Signature` header and your endpoint's signing secret:

```ts
import express from 'express';

app.post('/zapiack', express.raw({ type: 'application/json' }), (req, res) => {
  try {
    const { events } = zapiack.webhooks.verify(req.body, req.header('zapiack-signature'), process.env.ZAPIACK_WEBHOOK_SECRET!);
    for (const event of events) {
      if (event.type === 'push.clicked') console.log(event.externalUserId, event.messageId);
    }
    res.sendStatus(204);
  } catch {
    res.sendStatus(400);
  }
});
```

`verify` throws `ZapiackSignatureError` when the signature is missing, wrong, or older than five minutes. Return any `2xx` to
acknowledge; otherwise the delivery is retried for up to a day.

## Errors

```ts
import { isZapiackError } from '@zapiack/node';

try {
  await zapiack.sms.send(params);
} catch (error) {
  if (isZapiackError(error)) {
    console.error(error.code, error.status, error.requestId, error.details);
    if (error.code === 'insufficient_balance') { /* top up */ }
    if (error.code === 'rate_limited') await sleep((error.retryAfter ?? 1) * 1000);
  }
}
```

| `code` | When |
|---|---|
| `invalid_request` | The request was wrong. `details` lists what, when the API says |
| `authentication_failed` | The key is missing or not valid |
| `insufficient_balance` | The balance does not cover the send |
| `permission_denied` | The key may not do this |
| `not_found` | There is no such thing |
| `conflict` | It cannot be done in its current state, for example cancelling a push that has been sent |
| `unprocessable` | The request is well formed but cannot be done |
| `rate_limited` | Too many requests. `retryAfter` says how long to wait |
| `server_error` | Something failed on our side |
| `connection_error`, `timeout` | No answer was received |
| `invalid_signature` | A webhook was not signed by Zapiack |

Some endpoints add their own specific codes, such as `credential_invalid`; they are lower-case with underscores.

## Options

```ts
new Zapiack({
  apiKey: '…',            // or ZAPIACK_API_KEY
  baseUrl: 'https://api.zapiack.com/v1',
  timeout: 30_000,
  maxRetries: 2,
  appInfo: 'my-app/1.4.0', // added to the User-Agent
  fetch: myFetch,          // for proxies and tests
});
```

Every call also accepts `{ idempotencyKey, timeout, maxRetries, signal, headers }` as its last argument.

## License

MIT
