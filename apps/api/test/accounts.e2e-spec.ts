import { INestApplication } from '@nestjs/common';
import { PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { createApp, login, mkUser, PW, resetDb } from './helpers';

describe('Tài khoản & đổi mật khẩu (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const http = () => request(app.getHttpServer());
  const tok: Record<string, string> = {};
  const bearer = (k: string) => ({ Authorization: `Bearer ${tok[k]}` });
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    await resetDb(prisma);
    await prisma.user.deleteMany();
    await prisma.employee.deleteMany();
    const mk = async (code: string, email: string | null, extra = {}) =>
      (ids[code] = (
        await prisma.employee.create({
          data: { employeeCode: code, fullName: `NV ${code}`, email, ...extra },
        })
      ).id);
    await mk('N1', 'new1@acc.test');
    await mk('N2', '  New2@Acc.Test ');
    await mk('NOMAIL', null);
    await mk('GONE', 'gone@acc.test', { status: 'DA_NGHI' });
    await mk('DUP', 'admin@acc.test'); // trùng email admin
    await mk('M1', 'mgr@acc.test');
    await mk('E1', 'emp@acc.test');
    const admin = await mkUser(prisma, 'admin@acc.test', Role.ADMIN_HR);
    ids.admin = admin.id;
    await mkUser(prisma, 'mgr@acc.test', Role.MANAGER, ids.M1);
    await mkUser(prisma, 'emp@acc.test', Role.EMPLOYEE, ids.E1);
    app = await createApp();
    for (const [k, e] of [
      ['admin', 'admin@acc.test'],
      ['manager', 'mgr@acc.test'],
      ['employee', 'emp@acc.test'],
    ]) {
      tok[k] = (await login(app, e)).body.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  describe('tạo tài khoản', () => {
    it('HR tạo → nhân viên đăng nhập được bằng email nhân viên (chuẩn hóa)', async () => {
      const res = await http()
        .post('/api/accounts')
        .set(bearer('admin'))
        .send({ employeeId: ids.N2, role: 'EMPLOYEE', password: 'Init@1234' })
        .expect(201);
      expect(res.body).toMatchObject({ email: 'new2@acc.test', role: 'EMPLOYEE', isActive: true });
      expect(res.body.passwordHash).toBeUndefined();
      const l = await login(app, 'new2@acc.test', 'Init@1234');
      expect(l.status).toBe(200);
      expect(l.body.accessToken).toEqual(expect.any(String));
    });

    it('nhân viên đã có tài khoản → 409', async () => {
      await http()
        .post('/api/accounts')
        .set(bearer('admin'))
        .send({ employeeId: ids.N2, role: 'EMPLOYEE', password: 'Init@1234' })
        .expect(409);
    });

    it('thiếu email nhân viên / đã nghỉ việc / email trùng → lỗi', async () => {
      const post = (employeeId: string) =>
        http()
          .post('/api/accounts')
          .set(bearer('admin'))
          .send({ employeeId, role: 'EMPLOYEE', password: 'Init@1234' });
      await post(ids.NOMAIL).expect(400);
      await post(ids.GONE).expect(400);
      await post(ids.DUP).expect(409);
      await post('00000000-0000-4000-8000-000000000000').expect(404);
    });

    it('validate: mật khẩu ngắn, vai trò sai → 400', async () => {
      const p = (b: object) => http().post('/api/accounts').set(bearer('admin')).send(b);
      await p({ employeeId: ids.N1, role: 'EMPLOYEE', password: 'short' }).expect(400);
      await p({ employeeId: ids.N1, role: 'BOSS', password: 'Init@1234' }).expect(400);
      await p({ employeeId: 'x', role: 'EMPLOYEE', password: 'Init@1234' }).expect(400);
    });

    it('danh sách / lọc theo nhân viên, không lộ passwordHash', async () => {
      const all = await http().get('/api/accounts').set(bearer('admin')).expect(200);
      expect(all.body.length).toBeGreaterThanOrEqual(4);
      expect(JSON.stringify(all.body)).not.toContain('passwordHash');
      const one = await http()
        .get(`/api/accounts?employeeId=${ids.M1}`)
        .set(bearer('admin'))
        .expect(200);
      expect(one.body).toHaveLength(1);
      expect(one.body[0].employee.employeeCode).toBe('M1');
    });
  });

  describe('đổi vai trò, khóa/mở', () => {
    let uid: string;
    beforeAll(async () => {
      uid = (await prisma.user.findUniqueOrThrow({ where: { email: 'new2@acc.test' } })).id;
    });

    it('đổi vai trò', async () => {
      const r = await http()
        .patch(`/api/accounts/${uid}`)
        .set(bearer('admin'))
        .send({ role: 'MANAGER' })
        .expect(200);
      expect(r.body.role).toBe('MANAGER');
      await http()
        .patch(`/api/accounts/${uid}`)
        .set(bearer('admin'))
        .send({ role: 'X' })
        .expect(400);
    });

    it('khóa → token cũ 401 ở request kế tiếp, không đăng nhập lại được; mở lại OK', async () => {
      const t = (await login(app, 'new2@acc.test', 'Init@1234')).body.accessToken;
      await http().get('/api/auth/me').set('Authorization', `Bearer ${t}`).expect(200);
      await http()
        .patch(`/api/accounts/${uid}`)
        .set(bearer('admin'))
        .send({ isActive: false })
        .expect(200);
      await http().get('/api/auth/me').set('Authorization', `Bearer ${t}`).expect(401);
      expect((await login(app, 'new2@acc.test', 'Init@1234')).status).toBe(401);
      await http()
        .patch(`/api/accounts/${uid}`)
        .set(bearer('admin'))
        .send({ isActive: true })
        .expect(200);
      expect((await login(app, 'new2@acc.test', 'Init@1234')).status).toBe(200);
    });

    it('không tự khóa / tự hạ quyền; không bỏ Admin cuối cùng', async () => {
      await http()
        .patch(`/api/accounts/${ids.admin}`)
        .set(bearer('admin'))
        .send({ isActive: false })
        .expect(400);
      await http()
        .patch(`/api/accounts/${ids.admin}`)
        .set(bearer('admin'))
        .send({ role: 'MANAGER' })
        .expect(400);
      // Admin thứ hai: có thể bị admin 1 hạ quyền; nhưng khi chỉ còn 1 admin thì admin đó được bảo vệ.
      const a2 = await mkUser(prisma, 'admin2@acc.test', Role.ADMIN_HR);
      await http()
        .patch(`/api/accounts/${a2.id}`)
        .set(bearer('admin'))
        .send({ isActive: false })
        .expect(200);
      await http()
        .patch(`/api/accounts/${a2.id}`)
        .set(bearer('admin'))
        .send({ isActive: true })
        .expect(200);
    });

    it('id không tồn tại → 404', async () => {
      await http()
        .patch('/api/accounts/00000000-0000-4000-8000-000000000000')
        .set(bearer('admin'))
        .send({ isActive: false })
        .expect(404);
    });
  });

  describe('đặt lại mật khẩu (HR)', () => {
    it('mật khẩu cũ mất hiệu lực, mật khẩu mới dùng được', async () => {
      const u = await prisma.user.findUniqueOrThrow({ where: { email: 'new2@acc.test' } });
      await http()
        .post(`/api/accounts/${u.id}/reset-password`)
        .set(bearer('admin'))
        .send({ newPassword: 'Reset@5678' })
        .expect(200);
      expect((await login(app, 'new2@acc.test', 'Init@1234')).status).toBe(401);
      expect((await login(app, 'new2@acc.test', 'Reset@5678')).status).toBe(200);
      await http()
        .post(`/api/accounts/${u.id}/reset-password`)
        .set(bearer('admin'))
        .send({ newPassword: 'short' })
        .expect(400);
    });
  });

  describe('POST /auth/change-password', () => {
    it('chưa đăng nhập → 401', async () => {
      await http()
        .post('/api/auth/change-password')
        .send({ oldPassword: PW, newPassword: 'Another@123' })
        .expect(401);
    });

    it('mật khẩu cũ sai → 400', async () => {
      const r = await http()
        .post('/api/auth/change-password')
        .set(bearer('employee'))
        .send({ oldPassword: 'sai-roi', newPassword: 'Another@123' })
        .expect(400);
      expect(r.body.message).toBe('Mật khẩu cũ không đúng');
    });

    it('mật khẩu mới ngắn / trùng mật khẩu cũ → 400', async () => {
      const p = (b: object) =>
        http().post('/api/auth/change-password').set(bearer('employee')).send(b);
      await p({ oldPassword: PW, newPassword: 'short' }).expect(400);
      await p({ oldPassword: PW, newPassword: PW }).expect(400);
    });

    it('đổi thành công → đăng nhập bằng mật khẩu mới, cũ không dùng được', async () => {
      await http()
        .post('/api/auth/change-password')
        .set(bearer('employee'))
        .send({ oldPassword: PW, newPassword: 'Another@123' })
        .expect(200);
      expect((await login(app, 'emp@acc.test', PW)).status).toBe(401);
      expect((await login(app, 'emp@acc.test', 'Another@123')).status).toBe(200);
    });
  });

  describe('đồng bộ email nhân viên ↔ email đăng nhập', () => {
    let empId: string;
    beforeAll(async () => {
      empId = (
        await prisma.employee.create({
          data: { employeeCode: 'SYNC1', fullName: 'NV SYNC1', email: 'sync1@acc.test' },
        })
      ).id;
      await mkUser(prisma, 'sync1@acc.test', Role.EMPLOYEE, empId);
    });

    it('sửa email nhân viên → đăng nhập bằng email mới OK, email cũ 401', async () => {
      await http()
        .patch(`/api/employees/${empId}`)
        .set(bearer('admin'))
        .send({ email: '  Sync1.New@Acc.Test ' })
        .expect(200);
      expect((await login(app, 'sync1.new@acc.test')).status).toBe(200);
      expect((await login(app, 'sync1@acc.test')).status).toBe(401);
    });

    it('trùng email tài khoản khác → 409, không đổi gì', async () => {
      await http()
        .patch(`/api/employees/${empId}`)
        .set(bearer('admin'))
        .send({ email: 'EMP@acc.test' })
        .expect(409);
      expect((await login(app, 'sync1.new@acc.test')).status).toBe(200);
      const e = await prisma.employee.findUnique({ where: { id: empId } });
      expect(e?.email?.trim().toLowerCase()).toBe('sync1.new@acc.test');
    });

    it('xóa email khi đã có tài khoản → 400', async () => {
      for (const email of [null, '']) {
        await http()
          .patch(`/api/employees/${empId}`)
          .set(bearer('admin'))
          .send({ email })
          .expect(400);
      }
      expect((await login(app, 'sync1.new@acc.test')).status).toBe(200);
    });

    it('options?withoutAccount=true chỉ gồm nhân viên đang làm chưa có tài khoản', async () => {
      const res = await http()
        .get('/api/employees/options?withoutAccount=true')
        .set(bearer('admin'))
        .expect(200);
      const codes = res.body.map((x: { employeeCode: string }) => x.employeeCode);
      expect(codes).toContain('N1');
      expect(codes).not.toContain('GONE');
      expect(codes).not.toContain('SYNC1');
      expect(codes).not.toContain('M1');
    });
  });

  it('seed demo users: idempotent, đúng vai trò', async () => {
    const { seedDemoUsers } = await import('../src/seed');
    await prisma.user.deleteMany();
    await prisma.employee.deleteMany();
    for (const c of ['NV003', 'NV005']) {
      await prisma.employee.create({
        data: { employeeCode: c, fullName: c, email: `${c.toLowerCase()}@congty.vn` },
      });
    }
    process.env.SEED_MANAGER_PASSWORD = 'Manager@12345';
    process.env.SEED_EMPLOYEE_PASSWORD = 'Employee@12345';
    await seedDemoUsers(prisma);
    await seedDemoUsers(prisma);
    const users = await prisma.user.findMany({ orderBy: { email: 'asc' } });
    expect(users.map((u) => [u.email, u.role])).toEqual([
      ['nv003@congty.vn', 'MANAGER'],
      ['nv005@congty.vn', 'EMPLOYEE'],
    ]);
    expect((await login(app, 'nv003@congty.vn', 'Manager@12345')).status).toBe(200);
    delete process.env.SEED_MANAGER_PASSWORD;
    delete process.env.SEED_EMPLOYEE_PASSWORD;
  });
});
