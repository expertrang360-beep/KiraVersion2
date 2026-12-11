let inMemorySessionToken: string | null = null;
let inMemoryCartToken: string | null = null;

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function setInMemorySessionToken(token: string | null): void {
  inMemorySessionToken = token;
}

export function getInMemorySessionToken(): string | null {
  return inMemorySessionToken;
}

export function setInMemoryCartToken(token: string | null): void {
  inMemoryCartToken = token;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    timeoutMs?: number;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemorySessionToken) {
    headers.Authorization = `Bearer ${inMemorySessionToken}`;
  }
  if (inMemoryCartToken) {
    headers['X-Cart-Token'] = inMemoryCartToken;
  }
  if (options.headers) {
    Object.assign(headers, options.headers);
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 55000);

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method || 'GET',
      headers,
      credentials: 'include',
      signal: controller.signal,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (err) {
    window.clearTimeout(timer);
    if ((err as Error)?.name === 'AbortError') {
      throw new ApiError('The request timed out while waiting for the store. Please try again.', 408, 'TIMEOUT');
    }
    throw new ApiError(
      'Unable to connect right now. Please check your connection and try again.',
      0,
      'NETWORK_ERROR'
    );
  }
  window.clearTimeout(timer);

  const payload = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
    cartToken?: string;
  };

  if (payload && typeof payload === 'object' && 'cartToken' in payload && typeof payload.cartToken === 'string') {
    inMemoryCartToken = payload.cartToken;
  }

  if (!response.ok) {
    throw new ApiError(payload?.error || `Request failed (${response.status})`, response.status, payload?.code);
  }

  return payload;
}

export async function downloadProtectedFile(path: string, fallbackName: string): Promise<void> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (inMemorySessionToken) {
    headers.Authorization = `Bearer ${inMemorySessionToken}`;
  }

  const response = await fetch(path, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    const errPayload = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
    throw new ApiError(
      errPayload?.error || `Unable to download file (${response.status})`,
      response.status,
      errPayload?.code
    );
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackName || 'kira-secret-download';

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
