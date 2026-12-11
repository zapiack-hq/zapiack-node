# Changelog

All notable changes to @zapiack/node are listed here. Versions follow [semantic versioning](https://semver.org).

## 0.4.0

- `push.embed.createSession()`: show your push templates, with previews, inside your own product.

## 0.3.0

- Send a push with a template: `push.send({ templateId, variables, target })`. `title` and `body` are no longer required when `templateId` is given.
- Designs support extra text, text styling, picture shapes, icon and round buttons, and up to 6 buttons on the grid. `options.urgent` for things that cannot wait.
- `push.templates`: create, list, update, publish and delete templates from your code, and `guide()` to learn how a design is written.

## 0.2.1

- Voice & Video is in pilot beta. An account needs access before it can create a room, start a call or mint a call token; until then those requests fail with HTTP 403 and the error code `calls_pilot_access_required` (`ZapiackError.code`, the same in every SDK). Request access in the Zapiack dashboard under Voice & Video.

## 0.2.0

Adds Realtime (tokens, publishing, batches, history, presence, channels, disconnecting people) and Calls (starting, answering, declining and ending calls, rooms, join tokens, webhooks).

## 0.1.0

First release.

Retries safely, adds an idempotency key to every send, raises errors with stable codes, pages through lists and verifies webhook signatures.
Covers email (sending, contacts, segments, templates, domains, broadcasts), SMS and push (messages, segments, images, results and webhooks).
