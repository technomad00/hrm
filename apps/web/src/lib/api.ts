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

export interface RowError {
  row: number;
  message: string;
}

// Lỗi import Excel: kèm danh sách lỗi theo dòng.
export class ImportError extends ApiError {
  constructor(
    status: number,
    message: string,
    public errors: RowError[],
  ) {
    super(status, message);
  }
}

async function raw(path: string, init: RequestInit = {}): Promise<Response> {
  const token = tokenStore.get();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, toMessage(0, null));
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    if (res.status === 401) onUnauthorized();
    const errors = Array.isArray((data as { errors?: unknown })?.errors)
      ? (data as { errors: RowError[] }).errors
      : null;
    const msg = toMessage(res.status, data);
    throw errors ? new ImportError(res.status, msg, errors) : new ApiError(res.status, msg);
  }
  return res;
}

// Tải file (có header Authorization) rồi kích hoạt lưu về máy.
export async function downloadFile(path: string, filename: string) {
  const blob = await (await raw(path)).blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function uploadFile<T>(path: string, file: File): Promise<T> {
  const body = new FormData();
  body.append('file', file);
  return (await raw(path, { method: 'POST', body })).json() as Promise<T>;
}
