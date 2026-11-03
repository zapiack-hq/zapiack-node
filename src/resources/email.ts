import { RequestOptions } from '../http';
import { Page, PageList, paginate, toMeta } from '../pagination';
import { Dict, Resource, UploadFile, formWithFile } from './base';

export interface EmailAttachment {
  filename: string;
  /** The file's bytes, or the same base64-encoded. */
  content: string | Uint8Array;
}

export interface SendEmailParams {
  from: string;
  to: string | string[];
  subject?: string;
  html?: string;
  text?: string;
  /** Send a saved template instead of writing `html`. */
  templateId?: string;
  variables?: Record<string, string>;
  replyTo?: string;
  attachments?: EmailAttachment[];
}

export interface SendEmailResult {
  id: string;
  status: string;
  to: string[];
  subject: string;
  /** Present only when some recipients were left out, with who and why. */
  suppressed?: unknown[];
}

export interface SendEmailBatchResult {
  total: number;
  succeeded: number;
  failed: number;
  results: Array<{ index: number; to: string[]; status: string; id?: string; error?: string }>;
}

export interface EmailStatus {
  id: string;
  from: string;
  to: string[];
  subject: string;
  status: string;
  messageId?: string | null;
  attempts: number;
  sentAt?: string | null;
  [field: string]: unknown;
}

export interface Contact {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  status: string;
  metaData?: Dict | null;
  [field: string]: unknown;
}

export interface CreateContactParams {
  email: string;
  firstName?: string;
  lastName?: string;
  metaData?: Dict;
  segmentIds?: string[];
}

export interface ListContactsParams {
  page?: number;
  limit?: number;
  search?: string;
  email?: string;
  status?: 'SUBSCRIBED' | 'UNSUBSCRIBED' | 'BANNED' | 'BOUNCED' | 'COMPLAINED';
  segmentId?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

const toBase64 = (content: string | Uint8Array): string => (typeof content === 'string' ? content : Buffer.from(content).toString('base64'));

function emailBody(params: SendEmailParams): Dict {
  const { to, attachments, ...rest } = params;
  return {
    ...rest,
    to: Array.isArray(to) ? to : [to],
    ...(attachments ? { attachments: attachments.map((a) => ({ filename: a.filename, content: toBase64(a.content) })) } : {}),
  };
}

class Contacts extends Resource {
  list(params: ListContactsParams = {}, options?: RequestOptions): PageList<Contact> {
    const fetchPage = async (page: number): Promise<Page<Contact>> => {
      const res = await this.http.request<{ data: Contact[]; meta?: Dict }>({ method: 'GET', path: 'email/contacts', query: { ...params, page } }, options);
      return new Page(res.data, toMeta(res.meta as never, res.data.length), fetchPage);
    };
    return paginate(fetchPage, params.page ?? 1);
  }

  create(params: CreateContactParams, options?: RequestOptions): Promise<Contact> {
    return this.http.request({ method: 'POST', path: 'email/contacts', body: params }, options);
  }

  createMany(params: { contacts: Array<Omit<CreateContactParams, 'segmentIds'>>; segmentId?: string; updateExisting?: boolean }, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: 'email/contacts/batch', body: params }, options);
  }

  get(id: string, options?: RequestOptions): Promise<Contact> {
    return this.http.request({ method: 'GET', path: `email/contacts/${encodeURIComponent(id)}` }, options);
  }

  update(id: string, params: Partial<CreateContactParams> & { status?: string }, options?: RequestOptions): Promise<Contact> {
    return this.http.request({ method: 'PATCH', path: `email/contacts/${encodeURIComponent(id)}`, body: params }, options);
  }

  remove(id: string, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `email/contacts/${encodeURIComponent(id)}` }, options);
  }

  unsubscribe(id: string, options?: RequestOptions): Promise<Contact> {
    return this.http.request({ method: 'POST', path: `email/contacts/${encodeURIComponent(id)}/unsubscribe` }, options);
  }

  resubscribe(id: string, options?: RequestOptions): Promise<Contact> {
    return this.http.request({ method: 'POST', path: `email/contacts/${encodeURIComponent(id)}/resubscribe` }, options);
  }
}

/** A group of contacts you can send a broadcast to. */
export interface EmailSegment {
  id: string;
  name: string;
  description?: string | null;
  /** Anything else the API adds. */
  [key: string]: unknown;
}

class Segments extends Resource {
  list(options?: RequestOptions): Promise<EmailSegment[]> {
    return this.http.request({ method: 'GET', path: 'email/segments' }, options);
  }

  create(params: { name: string; description?: string }, options?: RequestOptions): Promise<EmailSegment> {
    return this.http.request({ method: 'POST', path: 'email/segments', body: params }, options);
  }

  get(id: string, options?: RequestOptions): Promise<EmailSegment> {
    return this.http.request({ method: 'GET', path: `email/segments/${encodeURIComponent(id)}` }, options);
  }

  update(id: string, params: { name?: string; description?: string }, options?: RequestOptions): Promise<EmailSegment> {
    return this.http.request({ method: 'PATCH', path: `email/segments/${encodeURIComponent(id)}`, body: params }, options);
  }

  remove(id: string, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `email/segments/${encodeURIComponent(id)}` }, options);
  }

  addContacts(id: string, contactIds: string[], options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `email/segments/${encodeURIComponent(id)}/contacts`, body: { contactIds } }, options);
  }

  removeContacts(id: string, contactIds: string[], options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'DELETE', path: `email/segments/${encodeURIComponent(id)}/contacts`, body: { contactIds } }, options);
  }
}

class Templates extends Resource {
  list(options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: 'email/templates' }, options);
  }

  get(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: `email/templates/${encodeURIComponent(id)}` }, options);
  }

  create(params: { name: string; subject: string; html: string; category?: string }, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: 'email/templates', body: params }, options);
  }

  update(id: string, params: { name?: string; subject?: string; category?: string }, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'PATCH', path: `email/templates/${encodeURIComponent(id)}`, body: params }, options);
  }

  replaceContent(id: string, html: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'PUT', path: `email/templates/${encodeURIComponent(id)}/content`, body: { html } }, options);
  }

  duplicate(id: string, params: { name?: string } = {}, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `email/templates/${encodeURIComponent(id)}/duplicate`, body: params }, options);
  }

  submit(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `email/templates/${encodeURIComponent(id)}/submit` }, options);
  }

  remove(id: string, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `email/templates/${encodeURIComponent(id)}` }, options);
  }

  /** The images a template uses. */
  listAssets(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: `email/templates/${encodeURIComponent(id)}/assets` }, options);
  }

  /** Uploads an image (PNG, JPEG, GIF or WebP, up to 5 MB) for a template to use. */
  uploadAsset(id: string, file: UploadFile, params: { name?: string } = {}, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `email/templates/${encodeURIComponent(id)}/assets`, form: formWithFile(file, params) }, options);
  }

  /** Links an image that is already online. */
  addAssetUrl(id: string, params: { url: string; name?: string }, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `email/templates/${encodeURIComponent(id)}/assets/url`, body: params }, options);
  }

  removeAsset(id: string, assetId: string, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `email/templates/${encodeURIComponent(id)}/assets/${encodeURIComponent(assetId)}` }, options);
  }
}

class Domains extends Resource {
  /** Registers a sending domain and returns the DNS records to publish. */
  add(domain: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: 'email/domains', body: { domain } }, options);
  }

  list(options?: RequestOptions): Promise<Dict[]> {
    return this.http.request({ method: 'GET', path: 'email/domains' }, options);
  }

  get(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: `email/domains/${encodeURIComponent(id)}` }, options);
  }

  verify(id: string, options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'POST', path: `email/domains/${encodeURIComponent(id)}/verify` }, options);
  }

  remove(id: string, options?: RequestOptions): Promise<void> {
    return this.http.request({ method: 'DELETE', path: `email/domains/${encodeURIComponent(id)}` }, options);
  }
}

export class Email extends Resource {
  readonly contacts = new Contacts(this.http);
  readonly segments = new Segments(this.http);
  readonly templates = new Templates(this.http);
  readonly domains = new Domains(this.http);

  /** Sends one email. Repeating the call with the same `idempotencyKey` never sends it twice. */
  send(params: SendEmailParams, options?: RequestOptions): Promise<SendEmailResult> {
    return this.http.request({ method: 'POST', path: 'email/send', body: emailBody(params), send: true }, options);
  }

  /** Sends up to 100 emails in one request. One failing does not stop the others: read `results`. */
  sendBatch(emails: SendEmailParams[], options?: RequestOptions): Promise<SendEmailBatchResult> {
    return this.http.request({ method: 'POST', path: 'email/batch', body: { emails: emails.map(emailBody) }, send: true }, options);
  }

  get(id: string, options?: RequestOptions): Promise<EmailStatus> {
    return this.http.request({ method: 'GET', path: `email/${encodeURIComponent(id)}` }, options);
  }

  retry(id: string, options?: RequestOptions): Promise<{ id: string; status: string; message: string }> {
    return this.http.request({ method: 'POST', path: `email/${encodeURIComponent(id)}/retry`, send: true }, options);
  }

  /** Addresses Zapiack will not send to: bounces, complaints and unsubscribes. */
  suppressions(options?: RequestOptions): Promise<Dict> {
    return this.http.request({ method: 'GET', path: 'email/suppressions' }, options);
  }
}
