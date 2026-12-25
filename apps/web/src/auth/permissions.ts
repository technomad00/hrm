import type { Role } from './AuthContext';

// Chỉ để ẩn/hiện UI; quyền thật được kiểm ở server.
export const canManageOrg = (role?: Role) => role === 'ADMIN_HR';
export const canManageAssets = (role?: Role) => role === 'ADMIN_HR';
