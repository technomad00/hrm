/** Chỉ cho phép đường dẫn nội bộ để tránh open redirect. */
export function safeReturnUrl(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw[1] === '/' || raw[1] === '\\' || raw.startsWith('/login'))
    return '/';
  return raw;
}

export function loginPath(returnUrl: string): string {
  const safe = safeReturnUrl(returnUrl);
  return safe === '/' ? '/login' : `/login?returnUrl=${encodeURIComponent(safe)}`;
}
