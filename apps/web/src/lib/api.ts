const TOKEN_KEY = 'hrm_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Gắn bởi AuthProvider: được gọi khi gặp 401 trên request có xác thực.
let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

function toMessage(status: number, body: unknown): string {
  const m = (body as { message?: string | string[] } | null)?.message;
  if (Array.isArray(m) && m.length) return m[0];
  if (typeof m === 'string' && m) return m;
  if (status === 0) return 'Không kết nối được máy chủ. Vui lòng thử lại.';
  if (status >= 500) return 'Lỗi máy chủ. Vui lòng thử lại sau.';
  return 'Đã xảy ra lỗi. Vui lòng thử lại.';
}

export async function api<T>(
  path: string,
  opts: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const { method = 'GET', body, auth = true } = opts;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = tokenStore.get();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, toMessage(0, null));
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && auth) onUnauthorized();
    throw new ApiError(res.status, toMessage(res.status, data));
  }
  return data as T;
}
