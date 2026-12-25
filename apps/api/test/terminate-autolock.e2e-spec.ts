import { INestApplication } from '@nestjs/common';
import { PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { createApp, login, mkUser, resetDb } from './helpers';

describe('Tự khóa tài khoản khi cho nghỉ việc (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const http = () => request(app.getHttpServer());
  const ids: Record<string, string> = {};
  let adminTok: string;
  const mk = async (code: string) =>
    (ids[code] = (
      await prisma.employee.create({
        data: { employeeCode: code, fullName: `NV ${code}`, email: `${code}@lock.test` },
      })
    ).id);
  const terminate = (id: string, tok = adminTok) =>
    http()
      .post(`/api/employees/${id}/terminate`)
      .set({ Authorization: `Bearer ${tok}` })
      .send({ terminationDate: '2026-12-20' });

  beforeAll(async () => {
    await resetDb(prisma);
    await prisma.user.deleteMany();
    await prisma.assetAssignment.deleteMany();
    await prisma.employee.deleteMany();
    await mk('ADM');
    await mk('ADM2');
    await mk('EMP');
    await mk('NOACC');
    await mkUser(prisma, 'adm@lock.test', Role.ADMIN_HR, ids.ADM);
    await mkUser(prisma, 'emp@lock.test', Role.EMPLOYEE, ids.EMP);
    app = await createApp();
    adminTok = (await login(app, 'adm@lock.test')).body.accessToken;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('nhân viên có tài khoản: khóa tài khoản, token cũ và đăng nhập lại → 401', async () => {
    const empTok = (await login(app, 'emp@lock.test')).body.accessToken;
    await http()
      .get('/api/auth/me')
      .set({ Authorization: `Bearer ${empTok}` })
      .expect(200);
    await terminate(ids.EMP).expect(200);
    const u = await prisma.user.findUnique({ where: { employeeId: ids.EMP } });
    expect(u?.isActive).toBe(false);
    await http()
      .get('/api/auth/me')
      .set({ Authorization: `Bearer ${empTok}` })
      .expect(401);
    expect((await login(app, 'emp@lock.test')).status).toBe(401);
  });

  it('nhân viên không có tài khoản vẫn nghỉ việc được', async () => {
    await terminate(ids.NOACC).expect(200);
  });

  it('ADMIN_HR cuối cùng → 400, không đổi trạng thái, không khóa', async () => {
    const res = await terminate(ids.ADM).expect(400);
    expect(res.body.message).toContain('Admin/HR');
    expect((await prisma.employee.findUnique({ where: { id: ids.ADM } }))?.status).not.toBe(
      'DA_NGHI',
    );
    expect((await prisma.user.findUnique({ where: { employeeId: ids.ADM } }))?.isActive).toBe(true);
  });

  it('còn ADMIN_HR khác đang hoạt động thì cho nghỉ ADMIN_HR được', async () => {
    await mkUser(prisma, 'adm2@lock.test', Role.ADMIN_HR, ids.ADM2);
    await terminate(ids.ADM2).expect(200);
    expect((await prisma.user.findUnique({ where: { employeeId: ids.ADM2 } }))?.isActive).toBe(
      false,
    );
  });
});
