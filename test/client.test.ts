import { afterEach, describe, expect, it, vi } from 'vitest';
import { VERSION, Zapiack, ZapiackConfigError } from '../src';
import pkg from '../package.json';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('setting up the client', () => {
  it('takes the key as the first argument, or in the options, or from the environment', () => {
    expect(() => new Zapiack('zpk_a_b')).not.toThrow();
    expect(() => new Zapiack({ apiKey: 'zpk_a_b' })).not.toThrow();
    vi.stubEnv('ZAPIACK_API_KEY', 'zpk_env_key');
    expect(() => new Zapiack()).not.toThrow();
  });

  it('says plainly when there is no key', () => {
    vi.stubEnv('ZAPIACK_API_KEY', '');
    expect(() => new Zapiack()).toThrow(ZapiackConfigError);
    expect(() => new Zapiack({})).toThrow('No API key');
  });

  it('refuses a public app key, which belongs inside an app', () => {
    expect(() => new Zapiack('pk_live_abcdefghij')).toThrow('public app key');
  });

  it('refuses a secret key in a browser, unless told it is understood', () => {
    vi.stubGlobal('window', { document: {} });
    expect(() => new Zapiack('zpk_a_b')).toThrow('never be in code that runs in a browser');
    expect(() => new Zapiack({ apiKey: 'zpk_a_b', dangerouslyAllowBrowser: true })).not.toThrow();
  });

  it('is not mistaken for a browser by a server runtime that defines window', () => {
    vi.stubGlobal('window', {});
    expect(() => new Zapiack('zpk_a_b')).not.toThrow();
  });

  it('offers every product and the webhook helper', () => {
    const z = new Zapiack('zpk_a_b');
    for (const product of ['email', 'sms', 'whatsapp', 'push', 'webhooks'] as const) expect(z[product]).toBeDefined();
    expect(typeof z.email.send).toBe('function');
    expect(typeof z.push.messages.cancel).toBe('function');
  });

  it('reports one version, the same as the package', () => {
    expect(VERSION).toBe(pkg.version);
  });
});
