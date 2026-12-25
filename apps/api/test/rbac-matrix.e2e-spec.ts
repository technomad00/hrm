import { INestApplication } from '@nestjs/common';
import { PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { createApp, login, mkUser, resetDb } from './helpers';

// Ma trận quyền 3 vai trò cho các API đã có. Guard chạy trước validation/xử lý nên với route bị
// chặn chỉ cần kiểm 403 (kể cả body rỗng). Route cho phép chỉ kiểm "không phải 401/403".
const ZERO = '00000000-0000-4000-8000-000000000000';
type Who = 'none' | 'admin' | 'manager' | 'employee';
type Method = 'get' | 'post' | 'patch' | 'delete';

const ADMIN_ONLY: [Method, string][] = [
  ['post', '/api/departments'],
  ['patch', `/api/departments/${ZERO}`],
  ['delete', `/api/departments/${ZERO}`],
  ['post', '/api/positions'],
  ['patch', `/api/positions/${ZERO}`],
  ['delete', `/api/positions/${ZERO}`],
  ['get', '/api/employees/options'],
  ['post', '/api/employees'],
  ['patch', `/api/employees/${ZERO}`],
  ['post', `/api/employees/${ZERO}/terminate`],
  ['get', '/api/accounts'],
  ['post', '/api/accounts'],
  ['patch', `/api/accounts/${ZERO}`],
  ['post', `/api/accounts/${ZERO}/reset-password`],
];
const ALL_AUTHENTICATED: [Method, string][] = [
  ['get', '/api/departments'],
  ['get', '/api/positions'],
  ['get', '/api/employees'],
  ['get', '/api/auth/me'],
];

describe('Ma trận phân quyền (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const tok: Record<string, string> = {};

  beforeAll(async () => {
    await resetDb(prisma);
    await prisma.user.deleteMany();
    await prisma.employee.deleteMany();
    await mkUser(prisma, 'admin@rbac.test', Role.ADMIN_HR);
    await mkUser(prisma, 'manager@rbac.test', Role.MANAGER);
    await mkUser(prisma, 'employee@rbac.test', Role.EMPLOYEE);
    app = await createApp();
    for (const k of ['admin', 'manager', 'employee']) {
      tok[k] = (await login(app, `${k}@rbac.test`)).body.accessToken;
    }
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  const call = (who: Who, m: Method, url: string) => {
    const r = request(app.getHttpServer())[m](url);
    return who === 'none' ? r : r.set('Authorization', `Bearer ${tok[who]}`);
  };

  describe.each(ADMIN_ONLY)('%s %s (chỉ ADMIN_HR)', (m, url) => {
    it('không token → 401', async () => {
      await call('none', m, url).send({}).expect(401);
    });
    it.each(['manager', 'employee'] as const)('%s → 403', async (who) => {
      await call(who, m, url).send({}).expect(403);
    });
    it('ADMIN_HR → được qua guard (không 401/403)', async () => {
      const res = await call('admin', m, url).send({});
      expect([401, 403]).not.toContain(res.status);
    });
  });

  describe.each(ALL_AUTHENTICATED)('%s %s (mọi user đăng nhập)', (m, url) => {
    it('không token → 401', async () => {
      await call('none', m, url).expect(401);
    });
    it.each(['admin', 'manager', 'employee'] as const)('%s → 200', async (who) => {
      await call(who, m, url).expect(200);
    });
  });

  it('token của user bị khóa → 401 trên mọi API', async () => {
    await prisma.user.update({ where: { email: 'employee@rbac.test' }, data: { isActive: false } });
    for (const [m, url] of [...ALL_AUTHENTICATED, ...ADMIN_ONLY]) {
      await call('employee', m, url).send({}).expect(401);
    }
    await prisma.user.update({ where: { email: 'employee@rbac.test' }, data: { isActive: true } });
  });
});
