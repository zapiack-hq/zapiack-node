import { RequestOptions } from '../http';
import { Page, PageList, paginate, toMeta } from '../pagination';
import { Dict, ListQuery, Resource, UploadFile, formWithFile } from './base';

export type PushPlatform = 'ios' | 'android' | 'web' | 'huawei';

/** Exactly one of these. */
export interface PushTarget {
  /** Everyone in a saved segment: the people listed in it, plus anyone with its tags. */
  segmentId?: string;
  deviceIds?: string[];
  /** Every device signed in as one of these users (the ids you pass to `login` in the app). */
  externalUserIds?: string[];
  /** Every device that has all of these tags. */
  tags?: Record<string, string | number | boolean>;
  all?: true;
}

export interface PushLink {
  /** Opened on iOS and Android. A custom scheme you registered, or an https link. */
  app?: string;
  /** Opened by web notifications, and by apps when there is no `app` link. https only. */
  web?: string;
}

export interface PushAction {
  id: string;
  title: string;
  /** Recorded when the button is tapped. */
  event?: string;
  link?: PushLink;
}

export interface PushOptions {
  priority?: 'high' | 'normal';
  ttlSeconds?: number;
  /** A newer push with the same key replaces the older one on the device. */
  collapseKey?: string;
  badge?: number;
  sound?: string;
  /** For things that cannot wait: drops down on Android and breaks through Focus on iPhone. */
  urgent?: boolean;
}

export interface PushTracking {
  /** How long after a tap later screens and events are credited to the push. Minutes, 1 to 1440. */
  windowMinutes?: number;
  screens?: boolean;
  /** Event names that count as a conversion when they happen inside the window. Up to five. */
  goals?: string[];
  /** One event name. Kept for older code; use `goals`. */
  goal?: string;
}

/** How a notification looks. All optional. */
export interface PushStyle {
  /** The notification's background, as #RRGGBB. Shown on Android. */
  color?: string;
  /** A small picture beside the text: an https address. Android and iOS show it collapsed, the web as the icon. */
  thumbnail?: string;
  /** `shine`: a translucent band that sweeps across the text, again and again. Shown on Android. */
  effect?: 'none' | 'shine';
}

export interface SendPushParams {
  target: PushTarget;
  /** A published template, designed in the dashboard or with `push.templates`. It supplies the title, body and look. */
  templateId?: string;
  /** Values for the template's `{{variables}}`. */
  variables?: Record<string, string | number | boolean>;
  /** Required unless `templateId` is given, which must not be combined with it. */
  title?: string;
  /** Required unless `templateId` is given. */
  body?: string;
  data?: Record<string, string | number | boolean>;
  link?: PushLink;
  /** A picture to show with the notification. An https address. */
  image?: string;
  /** Recorded when the notification itself is tapped. */
  event?: string;
  /** A colour, a thumbnail and a shine. On Android the SDK builds the notification itself when this is set. */
  style?: PushStyle;
  actions?: PushAction[];
  tracking?: PushTracking;
  platforms?: PushPlatform[];
  options?: PushOptions;
  /** Send later. An ISO 8601 time that includes its time zone. Leave it out to send now. */
  scheduledAt?: string | Date;
  /** Which push app, when the project has more than one. */
  appId?: string;
}

export interface SendPushResult {
  messageId: string;
  /** How many devices the audience holds right now. For a scheduled push it is worked out again when the push goes out. */
  targetedDevices: number;
  status: 'queued' | 'scheduled' | string;
  scheduledAt?: string;
  warnings?: string[];
  /** True when this answers a repeated request: nothing new was sent. */
  idempotent?: boolean;
}

export interface PushMessage {
  id: string;
  appId: string;
  status: 'scheduled' | 'queued' | 'sending' | 'done' | 'failed' | 'cancelled';
  scheduledAt: string | null;
  title: string;
  body: string;
  target: unknown;
  counts: { targeted: number; sent: number; received: number; failed: number; invalidTokens: number; clicked: number; converted: number };
  createdAt: string;
}

export interface PushDelivery {
  id: string;
  status: 'pending' | 'sent' | 'failed' | 'invalid_token';
  providerCode: string | null;
  attempts: number;
  sentAt: string | null;
  clickedAt: string | null;
  device: { id: string; platform: PushPlatform; externalUserId: string | null };
}

export interface PushFunnel {
  sent: number;
  received: number;
  receivedRate: number;
  tapped: number;
  clickThroughRate: number;
  buttons: Array<{ actionId: string | null; taps: number }>;
  converted: number;
  topScreens: Array<{ screen: string | null; views: number }>;
}

export interface PushDevice {
  id: string;
  installationId: string;
  platform: PushPlatform;
  externalUserId: string | null;
  tags: Record<string, string | number | boolean>;
  permission: 'granted' | 'denied' | 'provisional';
  appVersion: string | null;
  isActive: boolean;
  lastSeenAt: string;
  createdAt: string;
}

export type TagValue = string | number | boolean;

export interface PushSegment {
  id: string;
  appId: string;
  name: string;
  description: string | null;
  /** Every device with all of these tags. Empty when the segment is only the people listed in it. */
  tags: Record<string, TagValue>;
  /** People listed by hand. */
  members: number;
  /** Devices it reaches right now: on, and with notifications allowed. */
  devices: number;
  createdAt: string;
  updatedAt: string;
}

export interface PushSegmentMember {
  externalUserId: string;
  addedAt: string;
  /** Has a device that is on and allows notifications. */
  reachable: boolean;
}

export interface PushRetryResult {
  retried: number;
  skipped: Array<{ deliveryId: string; reason: 'device_gone' | 'not_failed' }>;
}

export type PushMetricsSeries = 'sent' | 'received' | 'tapped' | 'converted' | 'failed' | 'gone';

export interface PushMetricsParams {
  /** ISO 8601. Defaults to 30 days before `to`. */
  from?: string | Date;
  to?: string | Date;
  /** `hour` or `day`. The server coarsens it (to week or month) when the range would have too many points, and says so. */
  interval?: 'hour' | 'day' | 'week' | 'month';
  /** An IANA zone, like `Africa/Lagos`. Buckets are cut in it. Defaults to UTC. */
  tz?: string;
  appId?: string;
  platform?: PushPlatform;
  messageId?: string;
}

export interface PushMetricsOverview {
  range: { from: string; to: string };
  interval: 'hour' | 'day' | 'week' | 'month';
  requestedInterval: 'hour' | 'day' | 'week' | 'month';
  intervalAdjusted: boolean;
  rangeClamped: boolean;
  tz: string;
  /** Messages created in the range, even when nothing has been sent yet. */
  submitted: number;
  totals: Record<PushMetricsSeries, number>;
  /** Every bucket in the range, with zeros where nothing happened. */
  series: Array<{ bucket: string } & Record<PushMetricsSeries, number>>;
}

export interface PushMessageMetrics {
  counts: { targeted: number; sent: number; received: number; failed: number; gone: number; tapped: number; converted: number };
  rates: { delivered: number; received: number; tapped: number; converted: number };
  latency: { medianMinutesToTap: number | null; medianMinutesToEvent: number | null };
  byPlatform: Array<{ platform: PushPlatform; targeted: number; sent: number; failed: number; gone: number; received: number; tapped: number }>;
  failures: Array<{ status: 'failed' | 'invalid_token'; code: string | null; count: number }>;
  buttons: Array<{ actionId: string | null; title: string | null; taps: number }>;
  events: Array<{ name: string | null; people: number; medianMinutes: number | null }>;
  screens: Array<{ screen: string | null; views: number }>;
  timeline: { startedAt: string; bucketMinutes: number; points: Array<{ t: string; sent: number; received: number; tapped: number; converted: number }> } | null;
}

export interface PushReachable {
  total: number;
  byPlatform: Record<PushPlatform, number>;
  /** Phones in this audience with notifications turned off. They are left out of `total`. */
  muted: number;
}

export interface PushCredential {
  id: string;
  provider: 'APNS' | 'FCM' | 'HMS' | 'WEBPUSH';
  environment: string | null;
  status: 'VALID' | 'INVALID' | 'PENDING';
  meta: Dict;
  /** Safe to show: why the provider refused it, in words. */
  statusDetail?: string | null;
  validatedAt?: string | null;
  expiresAt?: string | null;
}

export interface PushApp {
  id: string;
  name: string;
  /** The key the mobile and web SDKs use. Safe to ship inside an app. */
  publicKey: string;
  iosBundleId: string | null;
  androidPackage: string | null;
  webOrigin: string | null;
  appSchemes: string[];
  vapidPublicKey: string | null;
  sendsPaused: boolean;
  credentials: PushCredential[];
  createdAt: string;
}

export interface CreatePushAppParams {
  /** Optional: push belongs to the project, so the app is named after it. */
  name?: string;
  platforms?: PushPlatform[];
  iosBundleId?: string;
  androidPackage?: string;
  webOrigin?: string;
  appSchemes?: string[];
}

export type PushWebhookEventName = 'push.clicked' | 'push.action' | 'push.screen' | 'push.event' | 'push.converted' | 'push.received' | 'push.sent' | 'push.failed';

export interface PushWebhookEndpoint {
  id: string;
  appId: string | null;
  url: string;
  events: PushWebhookEventName[];
  isActive: boolean;
  createdAt: string;
  /** Only on the answer to creating an endpoint or rotating its secret. Shown once. */
  secret?: string;
}

export interface ListDevicesParams extends ListQuery {
  appId?: string;
  externalUserId?: string;
  platform?: PushPlatform;
  active?: boolean;
}

function sendBody(params: SendPushParams): Dict {
  const { scheduledAt, appId, ...rest } = params;
  return { ...rest, ...(scheduledAt ? { scheduledAt: scheduledAt instanceof Date ? scheduledAt.toISOString() : scheduledAt } : {}), ...(appId ? { appId } : {}) };
}

/**
 * How a notification looks. Write `{{variableName}}` wherever the content changes from send to send.
 * Give each element a place with `at` on a 24-column grid (rows are 8 points) to control the layout and styling; without it
 * each phone shows its standard notification. Up to 24 elements, with 6 buttons on the grid (3 without). Colours are #RRGGBB, pictures are https addresses
 * (`push.images.upload` gives you one), and a link is https or a deep link in a scheme registered on your push app.
 */
export interface PushDesign {
  version: 1;
  /** The notification's background, as #RRGGBB. */
  background?: string;
  /** Opened when the notification is tapped. */
  link?: string;
  /** Only when browsers should open something other than `link`. */
  webLink?: string;
  elements: PushDesignElement[];
}

export interface PushTextLook {
  /** 10 to 32. */
  size?: number;
  color?: string;
  weight?: 'regular' | 'medium' | 'bold';
  align?: 'left' | 'center' | 'right';
}

export type PushButtonIcon = 'phone' | 'phone-off' | 'mic' | 'chat' | 'clock' | 'check' | 'close' | 'play' | 'cart' | 'bell' | 'heart' | 'star';

export interface PushButtonTargets {
  /** Only when browsers should open something other than `link`. */
  webLink?: string;
  /** Leaves the button out when its label comes out empty, which makes its variables optional. */
  hideIfEmpty?: boolean;
  /** Recorded when it is tapped. */
  event?: string;
}

/** One part of a design. `id` is yours: 1 to 32 letters, digits, - or _, unique within the design. */
export type PushDesignElement = { id: string; hidden?: boolean; at?: { x: number; y: number; w: number; h: number } } & (
  | ({ type: 'title'; text: string } & PushTextLook)
  | ({ type: 'body'; text: string } & PushTextLook)
  /** Any further line of writing. */
  | ({ type: 'text'; text: string } & PushTextLook)
  /** A small picture beside the text. */
  | { type: 'image'; url: string; shape?: 'square' | 'rounded' | 'circle' }
  /** A large picture shown when the notification is opened out. */
  | { type: 'bigPicture'; url: string; shape?: 'square' | 'rounded' | 'circle' }
  | ({
      type: 'button';
      /** 1 to 50 characters. */
      label: string;
      /** Empty to open the notification's own link. */
      link: string;
      tone?: 'primary' | 'secondary';
      icon?: PushButtonIcon;
      /** Your own icon in place of a built-in one: the https address of a square PNG. */
      iconUrl?: string;
      /** A darker lower edge on a round button. */
      raised?: boolean;
      /** `circle` is a round button showing only its icon. */
      shape?: 'pill' | 'circle';
      /** Button colours show in Zapiack's own rendering; a phone picks the colours of its own action buttons. */
      fill?: string;
      textColor?: string;
      border?: string;
      radius?: number;
    } & PushButtonTargets)
  | ({ type: 'quickReply'; label: string; link?: string } & PushButtonTargets)
  | { type: 'badge'; text: string; color?: string }
  | { type: 'progress'; /** 2 to 6 step names. */ steps: string[]; /** The step reached, such as `{{step}}`. */ current: string; color?: string }
  | { type: 'counter'; value: string; label: string; color?: string }
  | { type: 'date'; value: string; style: 'short' | 'long' | 'relative' }
  | {
      type: 'timer';
      mode: 'fixed' | 'perUser' | 'evergreen';
      /** The date it counts down to for `fixed`; a number of minutes otherwise. */
      source: string;
      format: 'hmmss' | 'mmss' | 'dhm';
      look?: 'text' | 'pills';
      tick: boolean;
      /** 12 to 64. */
      size: number;
      weight: 'regular' | 'medium' | 'bold';
      color: string;
      label: string;
      onEnd: 'expired' | 'hide' | 'keep';
      expiredText: string;
    }
  /** An effect over the whole card. */
  | { type: 'animation'; effect: 'shine' | 'glow' | 'sparkle' | 'confetti' }
);

export interface PushTemplate {
  id: string;
  name: string;
  description: string | null;
  status: 'draft' | 'published';
  design: PushDesign;
  /** What a send with this template has to fill in. */
  variables: Array<{ name: string; type: 'string' | 'number' | 'date' | 'url'; optional?: boolean }>;
  createdAt: string;
  updatedAt: string;
}

class Templates extends Resource {
  /** The design format as the API checks it today: element types, fields, limits and an example. */
  guide(options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: 'push/templates/guide' }, options);
  }

  list(params: { search?: string; status?: 'draft' | 'published' } = {}, options?: RequestOptions): Promise<{ items: PushTemplate[]; counts: Dict }> {
    return this.http.request({ method: 'GET', path: 'push/templates', query: params }, options);
  }

  get(id: string, options?: RequestOptions): Promise<PushTemplate> {
    return this.http.request({ method: 'GET', path: `push/templates/${encodeURIComponent(id)}` }, options);
  }

  /**
   * Makes a template, which appears in the dashboard and is sent with `push.send({ templateId, variables, target })`.
   * Saved as a draft to review there, unless `publish` is true. Names are unique: use `list({ search })` and `update` for one
   * that already exists.
   */
  create(params: { name: string; description?: string; design: PushDesign; publish?: boolean }, options?: RequestOptions): Promise<PushTemplate> {
    return this.http.request({ method: 'POST', path: 'push/templates', body: params }, options);
  }

  update(id: string, params: { name?: string; description?: string | null; design?: PushDesign }, options?: RequestOptions): Promise<PushTemplate> {
    return this.http.request({ method: 'PATCH', path: `push/templates/${encodeURIComponent(id)}`, body: params }, options);
  }

  publish(id: string, options?: RequestOptions): Promise<PushTemplate> {
    return this.http.request({ method: 'POST', path: `push/templates/${encodeURIComponent(id)}/publish` }, options);
  }

  unpublish(id: string, options?: RequestOptions): Promise<PushTemplate> {
    return this.http.request({ method: 'POST', path: `push/templates/${encodeURIComponent(id)}/unpublish` }, options);
  }

  remove(id: string, options?: RequestOptions): Promise<{ id: string; deleted: true }> {
    return this.http.request({ method: 'DELETE', path: `push/templates/${encodeURIComponent(id)}` }, options);
  }
}

export interface CreateEmbedSessionParams {
  /** What the person may do besides look. */
  allow?: Array<'edit' | 'send'>;
  /** Only these templates. Leave out for all of the project's. */
  templateIds?: string[];
  /** Who a send goes to. Leave out to let the person type user ids (up to 100). */
  target?: PushTarget;
  /** Values you fix, which the person sees and cannot change. */
  variables?: Record<string, string | number | boolean>;
  /** Your page's origin, to be told with `postMessage` when something is sent or saved. */
  origin?: string;
  /** 60 to 3600. Defaults to 1800. */
  expiresInSeconds?: number;
  appId?: string;
}

class Embed extends Resource {
  /** A short-lived link that shows your push templates inside your own product. Put `url` in an iframe. Call from your server. */
  createSession(params: CreateEmbedSessionParams = {}, options?: RequestOptions): Promise<{ url: string; token: string; expiresAt: string }> {
    return this.http.request({ method: 'POST', path: 'push/embed/sessions', body: params }, options);
  }
}

class Messages extends Resource {
  get(id: string, options?: RequestOptions): Promise<PushMessage> {
    return this.http.request({ method: 'GET', path: `push/messages/${encodeURIComponent(id)}` }, options);
  }

  list(params: ListQuery & { appId?: string } = {}, options?: RequestOptions): PageList<PushMessage> {
    const fetchPage = async (page: number): Promise<Page<PushMessage>> => {
      const res = await this.http.request<{ messages: PushMessage[]; meta?: Dict }>({ method: 'GET', path: 'push/messages', query: { ...params, page } }, options);
      return new Page(res.messages, toMeta(res.meta as never, res.messages.length), fetchPage);
    };
    return paginate(fetchPage, params.page ?? 1);
  }

  /** Cancels a scheduled push. Once it has started going out it cannot be recalled. */
  cancel(id: string, options?: RequestOptions): Promise<PushMessage> {
    return this.http.request({ method: 'DELETE', path: `push/messages/${encodeURIComponent(id)}` }, options);
  }

  /** Moves a scheduled push to another time. */
  reschedule(id: string, scheduledAt: string | Date, options?: RequestOptions): Promise<PushMessage> {
    return this.http.request(
      { method: 'PATCH', path: `push/messages/${encodeURIComponent(id)}`, body: { scheduledAt: scheduledAt instanceof Date ? scheduledAt.toISOString() : scheduledAt } },
      options,
    );
  }

  /** Sends again to the devices a message failed for: all of them, or only the deliveries named. A device that is gone is never retried. */
  retry(id: string, params: { deliveryIds?: string[] } = {}, options?: RequestOptions): Promise<PushRetryResult> {
    return this.http.request({ method: 'POST', path: `push/messages/${encodeURIComponent(id)}/retry`, body: params }, options);
  }

  /** Counts, rates, platforms, failures, buttons, events and a timeline for one message. */
  metrics(id: string, options?: RequestOptions): Promise<PushMessageMetrics> {
    return this.http.request({ method: 'GET', path: `push/messages/${encodeURIComponent(id)}/metrics` }, options);
  }

  deliveries(id: string, params: ListQuery & { status?: PushDelivery['status'] } = {}, options?: RequestOptions): PageList<PushDelivery> {
    const fetchPage = async (page: number): Promise<Page<PushDelivery>> => {
      const res = await this.http.request<{ deliveries: PushDelivery[]; meta?: Dict }>({ method: 'GET', path: `push/messages/${encodeURIComponent(id)}/deliveries`, query: { ...params, page } }, options);
      return new Page(res.deliveries, toMeta(res.meta as never, res.deliveries.length), fetchPage);
    };
    return paginate(fetchPage, params.page ?? 1);
  }

  /** Sent, arrived, tapped, each button, converted, and the screens people went to next. */
  funnel(id: string, options?: RequestOptions): Promise<PushFunnel> {
    return this.http.request({ method: 'GET', path: `push/messages/${encodeURIComponent(id)}/funnel` }, options);
  }
}

class Devices extends Resource {
  list(params: ListDevicesParams = {}, options?: RequestOptions): PageList<PushDevice> {
    const fetchPage = async (page: number): Promise<Page<PushDevice>> => {
      const res = await this.http.request<{ devices: PushDevice[]; meta?: Dict }>({ method: 'GET', path: 'push/devices', query: { ...params, page } }, options);
      return new Page(res.devices, toMeta(res.meta as never, res.devices.length), fetchPage);
    };
    return paginate(fetchPage, params.page ?? 1);
  }

  get(id: string, params: { appId?: string } = {}, options?: RequestOptions): Promise<PushDevice> {
    return this.http.request({ method: 'GET', path: `push/devices/${encodeURIComponent(id)}`, query: params }, options);
  }

  /** Changes who a device belongs to or its tags. Tags you pass are merged with the ones it already has. */
  update(id: string, params: { externalUserId?: string | null; tags?: Record<string, string | number | boolean>; appId?: string }, options?: RequestOptions): Promise<PushDevice> {
    const { appId, ...body } = params;
    return this.http.request({ method: 'PATCH', path: `push/devices/${encodeURIComponent(id)}`, query: { appId }, body }, options);
  }

  /** Stops sending to a device and forgets who it belonged to. */
  remove(id: string, params: { appId?: string } = {}, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `push/devices/${encodeURIComponent(id)}`, query: params }, options);
  }
}

class Segments extends Resource {
  list(params: { appId?: string } = {}, options?: RequestOptions): Promise<{ segments: PushSegment[] }> {
    return this.http.request({ method: 'GET', path: 'push/segments', query: params }, options);
  }

  get(id: string, params: { appId?: string } = {}, options?: RequestOptions): Promise<PushSegment> {
    return this.http.request({ method: 'GET', path: `push/segments/${encodeURIComponent(id)}`, query: params }, options);
  }

  create(params: { name: string; description?: string; tags?: Record<string, TagValue>; appId?: string }, options?: RequestOptions): Promise<PushSegment> {
    return this.http.request({ method: 'POST', path: 'push/segments', body: params }, options);
  }

  update(id: string, params: { name?: string; description?: string | null; tags?: Record<string, TagValue>; appId?: string }, options?: RequestOptions): Promise<PushSegment> {
    const { appId, ...body } = params;
    return this.http.request({ method: 'PATCH', path: `push/segments/${encodeURIComponent(id)}`, query: { appId }, body }, options);
  }

  remove(id: string, params: { appId?: string } = {}, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `push/segments/${encodeURIComponent(id)}`, query: params }, options);
  }

  members(id: string, params: ListQuery & { appId?: string; search?: string } = {}, options?: RequestOptions): PageList<PushSegmentMember> {
    const fetchPage = async (page: number): Promise<Page<PushSegmentMember>> => {
      const res = await this.http.request<{ members: PushSegmentMember[]; meta?: Dict }>({ method: 'GET', path: `push/segments/${encodeURIComponent(id)}/members`, query: { ...params, page } }, options);
      return new Page(res.members, toMeta(res.meta as never, res.members.length), fetchPage);
    };
    return paginate(fetchPage, params.page ?? 1);
  }

  /** Adds people by the user ids your app gave Zapiack. Up to 1,000 at a time; someone already in is left as they are. */
  addMembers(id: string, externalUserIds: string[], params: { appId?: string } = {}, options?: RequestOptions): Promise<{ added: number; alreadyMembers: number }> {
    return this.http.request({ method: 'POST', path: `push/segments/${encodeURIComponent(id)}/members`, query: params, body: { externalUserIds } }, options);
  }

  removeMembers(id: string, externalUserIds: string[], params: { appId?: string } = {}, options?: RequestOptions): Promise<{ removed: number }> {
    return this.http.request({ method: 'POST', path: `push/segments/${encodeURIComponent(id)}/members/remove`, query: params, body: { externalUserIds } }, options);
  }
}

class Credentials extends Resource {
  /** An APNs key: the .p8 file's text, its key id and your team id. Checked with Apple before it is saved. */
  apns(appId: string, params: { privateKey: string; keyId: string; teamId: string; environment?: 'production' | 'sandbox' }, options?: RequestOptions): Promise<PushCredential> {
    return this.http.request({ method: 'PUT', path: `push/apps/${encodeURIComponent(appId)}/credentials/apns`, body: params }, options);
  }

  /** A Firebase service account: the JSON file's parsed content, or its text. Checked with Google before it is saved. */
  fcm(appId: string, params: { serviceAccount: string | Dict }, options?: RequestOptions): Promise<PushCredential> {
    return this.http.request({ method: 'PUT', path: `push/apps/${encodeURIComponent(appId)}/credentials/fcm`, body: params }, options);
  }

  /** Huawei Push Kit: the App ID and App Secret from AppGallery Connect. */
  hms(appId: string, params: { appId: string; appSecret: string }, options?: RequestOptions): Promise<PushCredential> {
    return this.http.request({ method: 'PUT', path: `push/apps/${encodeURIComponent(appId)}/credentials/hms`, body: params }, options);
  }

  /** Checks a stored key with its provider again. */
  validate(appId: string, credentialId: string, options?: RequestOptions): Promise<PushCredential> {
    return this.http.request({ method: 'POST', path: `push/apps/${encodeURIComponent(appId)}/credentials/${encodeURIComponent(credentialId)}/validate` }, options);
  }

  remove(appId: string, credentialId: string, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `push/apps/${encodeURIComponent(appId)}/credentials/${encodeURIComponent(credentialId)}` }, options);
  }
}

class Apps extends Resource {
  readonly credentials = new Credentials(this.http);

  list(options?: RequestOptions): Promise<PushApp[]> {
    return this.http.request({ method: 'GET', path: 'push/apps' }, options);
  }

  get(id: string, options?: RequestOptions): Promise<PushApp> {
    return this.http.request({ method: 'GET', path: `push/apps/${encodeURIComponent(id)}` }, options);
  }

  create(params: CreatePushAppParams, options?: RequestOptions): Promise<PushApp> {
    return this.http.request({ method: 'POST', path: 'push/apps', body: params }, options);
  }

  update(id: string, params: Partial<CreatePushAppParams>, options?: RequestOptions): Promise<PushApp> {
    return this.http.request({ method: 'PATCH', path: `push/apps/${encodeURIComponent(id)}`, body: params }, options);
  }

  remove(id: string, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `push/apps/${encodeURIComponent(id)}` }, options);
  }
}

class Webhooks extends Resource {
  list(options?: RequestOptions): Promise<PushWebhookEndpoint[]> {
    return this.http.request({ method: 'GET', path: 'push/webhooks' }, options);
  }

  /** The answer carries the signing secret once. Keep it: it is how you check a delivery came from Zapiack. */
  create(params: { url: string; events: PushWebhookEventName[]; appId?: string }, options?: RequestOptions): Promise<PushWebhookEndpoint> {
    return this.http.request({ method: 'POST', path: 'push/webhooks', body: params }, options);
  }

  update(id: string, params: { url?: string; events?: PushWebhookEventName[]; isActive?: boolean }, options?: RequestOptions): Promise<PushWebhookEndpoint> {
    return this.http.request({ method: 'PATCH', path: `push/webhooks/${encodeURIComponent(id)}`, body: params }, options);
  }

  rotateSecret(id: string, options?: RequestOptions): Promise<{ id: string; secret: string }> {
    return this.http.request({ method: 'POST', path: `push/webhooks/${encodeURIComponent(id)}/secret` }, options);
  }

  /** Sends a sample event to the endpoint and says whether it answered. */
  test(id: string, options?: RequestOptions): Promise<{ delivered: boolean; status?: number; error?: string }> {
    return this.http.request({ method: 'POST', path: `push/webhooks/${encodeURIComponent(id)}/test` }, options);
  }

  remove(id: string, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `push/webhooks/${encodeURIComponent(id)}` }, options);
  }
}

class Images extends Resource {
  /** Uploads a picture (PNG or JPEG, up to 2 MB) and answers with the https `url` to use as a push's `image`. */
  upload(file: UploadFile, options?: RequestOptions): Promise<{ url: string }> {
    return this.http.request({ method: 'POST', path: 'push/images', form: formWithFile(file) }, options);
  }
}

export class Push extends Resource {
  readonly messages = new Messages(this.http);
  readonly devices = new Devices(this.http);
  readonly segments = new Segments(this.http);
  readonly templates = new Templates(this.http);
  readonly embed = new Embed(this.http);
  readonly apps = new Apps(this.http);
  readonly webhooks = new Webhooks(this.http);
  readonly images = new Images(this.http);

  /** Counts over time for the project, or for one app, platform or message. Buckets are cut in `tz`, so a day is the viewer's own day. */
  metrics(params: PushMetricsParams = {}, options?: RequestOptions): Promise<PushMetricsOverview> {
    const iso = (v?: string | Date) => (v instanceof Date ? v.toISOString() : v);
    return this.http.request({ method: 'GET', path: 'push/metrics', query: { ...params, from: iso(params.from), to: iso(params.to) } }, options);
  }

  /** How many devices an audience would reach, per platform, before anything is sent. */
  reachable(params: { target: PushTarget; platforms?: PushPlatform[]; appId?: string }, options?: RequestOptions): Promise<PushReachable> {
    return this.http.request({ method: 'POST', path: 'push/reachable', body: params }, options);
  }

  /**
   * Sends a push notification to a device, a user, everyone with certain tags, or everyone. Answers once the push is accepted;
   * delivery is reported by webhook or by `messages.get`. Repeating the call with the same `idempotencyKey` never sends it twice.
   */
  send(params: SendPushParams, options?: RequestOptions): Promise<SendPushResult> {
    return this.http.request({ method: 'POST', path: 'push/messages', body: sendBody(params), send: true }, options);
  }
}
