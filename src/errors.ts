export type ZapiackErrorCode =
  | 'invalid_request'
  | 'authentication_failed'
  | 'insufficient_balance'
  | 'permission_denied'
  | 'not_found'
  | 'conflict'
  | 'unprocessable'
  | 'rate_limited'
  | 'server_error'
  | 'connection_error'
  | 'timeout'
  | 'invalid_signature'
  | (string & {});

export interface ZapiackErrorInit {
  message: string;
  status: number;
  code: ZapiackErrorCode;
  requestId?: string;
  details?: unknown;
  retryAfter?: number;
}

/**
 * Thrown for every failed request. `code` is stable and the same in every Zapiack SDK, `status` is the HTTP status (0 when no
 * response was received), and `requestId` identifies the request when you contact support.
 */
export class ZapiackError extends Error {
  readonly status: number;
  readonly code: ZapiackErrorCode;
  readonly requestId?: string;
  /** What the API said about each field that was wrong, when it said. */
  readonly details?: unknown;
  /** Seconds to wait before trying again, when the API asked for a pause. */
  readonly retryAfter?: number;

  constructor(init: ZapiackErrorInit) {
    super(init.message);
    this.name = 'ZapiackError';
    this.status = init.status;
    this.code = init.code;
    this.requestId = init.requestId;
    this.details = init.details;
    this.retryAfter = init.retryAfter;
  }
}

/** No response was received: the network failed or the request timed out. */
export class ZapiackConnectionError extends ZapiackError {
  constructor(init: Omit<ZapiackErrorInit, 'status'>) {
    super({ ...init, status: 0 });
    this.name = 'ZapiackConnectionError';
  }
}

/** A webhook did not carry a valid signature. */
export class ZapiackSignatureError extends ZapiackError {
  constructor(message: string) {
    super({ message, status: 400, code: 'invalid_signature' });
    this.name = 'ZapiackSignatureError';
  }
}

/** The client was set up wrongly, for example with no key or with a key that must not be used here. */
export class ZapiackConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZapiackConfigError';
  }
}

export const isZapiackError = (error: unknown): error is ZapiackError => error instanceof ZapiackError;

const BY_STATUS: Record<number, ZapiackErrorCode> = {
  400: 'invalid_request',
  401: 'authentication_failed',
  402: 'insufficient_balance',
  403: 'permission_denied',
  404: 'not_found',
  409: 'conflict',
  422: 'unprocessable',
  429: 'rate_limited',
};

const snake = (value: string) => value.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[\s-]+/g, '_').toLowerCase();

/** A code the API chose itself (`credential_invalid`, `OverageCapReached`) is kept; a generic status name is replaced by the status's code. */
function codeFor(status: number, body: unknown): ZapiackErrorCode {
  const named = body && typeof body === 'object' ? (body as { error?: unknown }).error : undefined;
  if (typeof named === 'string' && /^[A-Za-z]+(?:[_ -]?[A-Za-z]+)*$/.test(named)) {
    const generic = /^(bad request|unauthorized|forbidden|not found|conflict|unprocessable entity|too many requests|internal server error|payment required|service unavailable|bad gateway|gateway timeout)$/i.test(named);
    if (!generic) return snake(named);
  }
  if (status >= 500) return 'server_error';
  return BY_STATUS[status] ?? 'invalid_request';
}

function messageFor(status: number, body: unknown): { message: string; details?: unknown } {
  if (body && typeof body === 'object') {
    const b = body as { message?: unknown; errors?: unknown };
    const details = Array.isArray(b.errors) ? b.errors : Array.isArray(b.message) ? b.message : undefined;
    if (typeof b.message === 'string' && b.message) return { message: b.message, details };
    if (Array.isArray(b.message) && b.message.length) return { message: b.message.map(String).join('; '), details };
    if (Array.isArray(b.errors) && b.errors.length) return { message: b.errors.map(String).join('; '), details };
  }
  return { message: `The request failed with status ${status}` };
}

export function errorFromResponse(status: number, body: unknown, requestId: string | undefined, retryAfter?: number): ZapiackError {
  const { message, details } = messageFor(status, body);
  return new ZapiackError({ message, status, code: codeFor(status, body), requestId, details, retryAfter });
}
