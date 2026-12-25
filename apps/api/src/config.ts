export function jwtSecret(): string {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) {
    throw new Error('JWT_SECRET chưa được cấu hình (tối thiểu 32 ký tự)');
  }
  return s;
}
export function jwtExpiresIn(): string {
  return process.env.JWT_EXPIRES_IN || '8h';
}
