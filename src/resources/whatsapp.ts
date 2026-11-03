import { RequestOptions } from '../http';
import { Dict, Resource, UploadFile, formWithFile } from './base';

export interface WhatsappTemplateRef {
  name: string;
  language: string;
  variables?: string[];
}

export interface WhatsappMediaRef {
  id: string;
  caption?: string;
  filename?: string;
}

export type WhatsappMessageType = 'template' | 'text' | 'interactive' | 'image' | 'video' | 'document' | 'audio';

export interface SendWhatsappParams {
  /** The number you send from. */
  from: string;
  /** The recipient, with country code. */
  to: string;
  type: WhatsappMessageType;
  template?: WhatsappTemplateRef;
  body?: string;
  interactive?: Dict;
  media?: WhatsappMediaRef;
}

export interface WhatsappMessage {
  id: string;
  status: string;
  estimatedChargeUsd?: number;
  [field: string]: unknown;
}

export interface CreateWhatsappTemplateParams {
  name: string;
  language: string;
  category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  components: Dict[];
  numberId?: string;
}

class Templates extends Resource {
  list(options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: 'whatsapp/templates' }, options);
  }

  get(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: `whatsapp/templates/${encodeURIComponent(id)}` }, options);
  }

  create(params: CreateWhatsappTemplateParams, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: 'whatsapp/templates', body: params }, options);
  }

  /** Acknowledges that Meta changed a template's category, so the notice goes away. */
  dismissCategoryChange(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `whatsapp/templates/${encodeURIComponent(id)}/dismiss-category-change` }, options);
  }

  remove(id: string, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `whatsapp/templates/${encodeURIComponent(id)}` }, options);
  }
}

export interface ListWhatsappContactsParams {
  numberId?: string;
  optIn?: boolean;
  search?: string;
  [query: string]: unknown;
}

class Contacts extends Resource {
  list(params: ListWhatsappContactsParams = {}, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: 'whatsapp/contacts', query: params }, options);
  }

  optIn(params: { phone: string; [field: string]: unknown }, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: 'whatsapp/contacts/opt-in', body: params }, options);
  }

  optOut(params: { phone: string; [field: string]: unknown }, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: 'whatsapp/contacts/opt-out', body: params }, options);
  }
}

class Media extends Resource {
  /** Uploads a file to send in a message. Use the id it returns as `media.id`. */
  upload(file: UploadFile, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: 'whatsapp/media', form: formWithFile(file) }, options);
  }

  /** Has Zapiack fetch a file from a public address, instead of uploading its bytes. */
  uploadFromUrl(params: { url: string; filename?: string }, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: 'whatsapp/media/url', body: params }, options);
  }

  get(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: `whatsapp/media/${encodeURIComponent(id)}` }, options);
  }
}

export interface ListWhatsappConversationsParams {
  status?: string;
  assignee?: string;
  unread?: boolean;
  numberId?: string;
  search?: string;
  [query: string]: unknown;
}

class Conversations extends Resource {
  list(params: ListWhatsappConversationsParams = {}, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: 'whatsapp/conversations', query: params }, options);
  }

  get(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: `whatsapp/conversations/${encodeURIComponent(id)}` }, options);
  }

  /** The messages of a conversation, newest first. Pass `before` to page back in time. */
  messages(id: string, params: { before?: string; limit?: number } = {}, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: `whatsapp/conversations/${encodeURIComponent(id)}/messages`, query: params }, options);
  }

  /** Replies inside a conversation. Repeating the call with the same `idempotencyKey` never sends it twice. */
  reply(id: string, params: Omit<SendWhatsappParams, 'from' | 'to'> & { from?: string; to?: string }, options?: RequestOptions): Promise<WhatsappMessage> {
    return this.http.request({ method: 'POST', path: `whatsapp/conversations/${encodeURIComponent(id)}/messages`, body: params, send: true }, options);
  }

  /** Assigns the conversation to a team member, or to nobody when `userId` is null. */
  assign(id: string, userId: string | null, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `whatsapp/conversations/${encodeURIComponent(id)}/assign`, body: { userId } }, options);
  }

  markRead(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `whatsapp/conversations/${encodeURIComponent(id)}/read` }, options);
  }
}

export interface WhatsappBroadcastRecipient {
  phone: string;
  /** Values for the template's placeholders, in order. */
  variables?: string[];
}

export interface CreateWhatsappBroadcastParams {
  name: string;
  /** The number to send from. */
  numberId: string;
  template: WhatsappTemplateRef;
  recipients: WhatsappBroadcastRecipient[];
}

class Broadcasts extends Resource {
  create(params: CreateWhatsappBroadcastParams, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: 'whatsapp/broadcasts', body: params }, options);
  }

  list(params: { status?: string; [query: string]: unknown } = {}, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: 'whatsapp/broadcasts', query: params }, options);
  }

  get(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: `whatsapp/broadcasts/${encodeURIComponent(id)}` }, options);
  }

  addRecipients(id: string, recipients: WhatsappBroadcastRecipient[], options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `whatsapp/broadcasts/${encodeURIComponent(id)}/recipients`, body: { recipients } }, options);
  }

  recipients(id: string, params: { status?: string; [query: string]: unknown } = {}, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: `whatsapp/broadcasts/${encodeURIComponent(id)}/recipients`, query: params }, options);
  }

  /** Checks the broadcast before it starts: who can be reached, and what it will cost. */
  check(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `whatsapp/broadcasts/${encodeURIComponent(id)}/check` }, options);
  }

  /** Starts the broadcast now, or at `scheduledAt` (an ISO 8601 time). */
  start(id: string, params: { scheduledAt?: string | Date } = {}, options?: RequestOptions): Promise<Dict> {
    const scheduledAt = params.scheduledAt instanceof Date ? params.scheduledAt.toISOString() : params.scheduledAt;
    return this.http.request({ method: 'POST', path: `whatsapp/broadcasts/${encodeURIComponent(id)}/start`, body: scheduledAt ? { scheduledAt } : {} }, options);
  }

  pause(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `whatsapp/broadcasts/${encodeURIComponent(id)}/pause` }, options);
  }

  resume(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `whatsapp/broadcasts/${encodeURIComponent(id)}/resume` }, options);
  }

  cancel(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `whatsapp/broadcasts/${encodeURIComponent(id)}/cancel` }, options);
  }
}

/** Where Zapiack tells your server about WhatsApp events. Verify each request with `zapiack.webhooks.verify`. */
class WebhookEndpoints extends Resource {
  /** The signing secret in the answer is shown once. */
  create(params: { url: string; events?: string[] }, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: 'whatsapp/webhook-endpoints', body: params }, options);
  }

  list(options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: 'whatsapp/webhook-endpoints' }, options);
  }

  /** The events an endpoint can subscribe to. */
  eventTypes(options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: 'whatsapp/webhook-events' }, options);
  }

  update(id: string, params: { events: string[] }, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'PATCH', path: `whatsapp/webhook-endpoints/${encodeURIComponent(id)}`, body: params }, options);
  }

  /** Sends a signed sample to every endpoint. */
  test(options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: 'whatsapp/webhook-endpoints/test' }, options);
  }

  remove(id: string, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `whatsapp/webhook-endpoints/${encodeURIComponent(id)}` }, options);
  }

  /** Makes a new signing secret; the old one stops working. The new one is shown once. */
  rotateSecret(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `whatsapp/webhook-endpoints/${encodeURIComponent(id)}/rotate-secret` }, options);
  }

  /** Turns an endpoint back on after it was switched off for failing. */
  enable(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `whatsapp/webhook-endpoints/${encodeURIComponent(id)}/enable` }, options);
  }
}

class WebhookDeliveries extends Resource {
  list(params: { endpointId?: string; status?: string; limit?: number; [query: string]: unknown } = {}, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: 'whatsapp/webhook-deliveries', query: params }, options);
  }

  /** Sends a past delivery again, for example after you fixed your endpoint. */
  replay(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `whatsapp/webhook-deliveries/${encodeURIComponent(id)}/replay` }, options);
  }
}

export class Whatsapp extends Resource {
  readonly templates = new Templates(this.http);
  readonly contacts = new Contacts(this.http);
  readonly media = new Media(this.http);
  readonly conversations = new Conversations(this.http);
  readonly broadcasts = new Broadcasts(this.http);
  readonly webhookEndpoints = new WebhookEndpoints(this.http);
  readonly webhookDeliveries = new WebhookDeliveries(this.http);

  /** Sends a message. Repeating the call with the same `idempotencyKey` never sends or charges it twice. */
  send(params: SendWhatsappParams, options?: RequestOptions): Promise<WhatsappMessage> {
    return this.http.request({ method: 'POST', path: 'whatsapp/messages', body: params, send: true }, options);
  }

  sendTemplate(params: { from: string; to: string; template: WhatsappTemplateRef }, options?: RequestOptions): Promise<WhatsappMessage> {
    return this.send({ ...params, type: 'template' }, options);
  }

  sendText(params: { from: string; to: string; body: string }, options?: RequestOptions): Promise<WhatsappMessage> {
    return this.send({ ...params, type: 'text' }, options);
  }

  getMessage(id: string, options?: RequestOptions): Promise<WhatsappMessage> {
    return this.http.request({ method: 'GET', path: `whatsapp/messages/${encodeURIComponent(id)}` }, options);
  }

  numbers(options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: 'whatsapp/numbers' }, options);
  }
}
