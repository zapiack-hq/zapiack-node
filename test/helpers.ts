import { Zapiack, ZapiackOptions } from '../src';

export interface Recorded {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
  /** Set when the request was a file upload. */
  form?: FormData;
}

type Reply = { status?: number; body?: unknown; headers?: Record<string, string> } | Error;

/** A fetch that records what it was asked and answers from a script, one reply per call (the last repeats). */
export function scripted(...replies: Reply[]) {
  const calls: Recorded[] = [];
  const fn = (async (url: string, init: { method: string; headers: Record<string, string>; body?: string | FormData }) => {
    const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
    calls.push({ url, method: init.method, headers: init.headers, body: init.body && !isForm ? JSON.parse(init.body as string) : undefined, ...(isForm ? { form: init.body as FormData } : {}) });
    const reply = replies[Math.min(calls.length - 1, replies.length - 1)] ?? { status: 200, body: {} };
    if (reply instanceof Error) throw reply;
    const status = reply.status ?? 200;
    const text = reply.body === undefined ? '' : JSON.stringify(reply.body);
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (name: string) => reply.headers?.[name.toLowerCase()] ?? null },
      text: async () => text,
    };
  }) as unknown as typeof fetch;
  return { fn, calls };
}

export function client(replies: Reply[] = [{ body: {} }], options: ZapiackOptions = {}) {
  const f = scripted(...replies);
  const sleeps: number[] = [];
  const zapiack = new Zapiack({ apiKey: 'zpk_abc12345_secret', fetch: f.fn, sleep: async (ms) => void sleeps.push(ms), ...options });
  return { zapiack, calls: f.calls, sleeps };
}
