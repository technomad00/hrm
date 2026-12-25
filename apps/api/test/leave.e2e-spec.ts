import { INestApplication } from '@nestjs/common';
import { PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { seedEmployeeProfiles, seedLeave, seedOrg } from '../src/seed';
import { createApp, login, mkUser, resetDb } from './helpers';

describe('Nghỉ phép 1 (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const http = () => request(app.getHttpServer());
  const tok: Record<string, string> = {};
  const auth = (k: string) => ({ Authorization: `Bearer ${tok[k]}` });
  const ids: Record<string, string> = {};
  let annual: string;
  let sick: string;

  const body = (o: Record<string, unknown> = {}) => ({
    typeId: annual,
    fromDate: '2026-12-21',
    toDate: '2026-12-21',
    reason: 'test',
    ...o,
  });
  const create = (k: string, o: Record<string, unknown> = {}) =>
    http().post('/api/leave-requests').set(auth(k)).send(body(o));

  beforeAll(async () => {
    await resetDb(prisma);
    await prisma.leaveRequest.deleteMany();
    await prisma.leaveBalance.deleteMany();
    await prisma.leaveType.deleteMany();
    await prisma.user.deleteMany();
    await prisma.asset.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.department.deleteMany();
    await prisma.position.deleteMany();
    app = await createApp();
    const mk = (code: string) =>
      prisma.employee.create({ data: { employeeCode: code, fullName: `NV ${code}` } });
    for (const c of ['E01', 'E02', 'M01']) ids[c] = (await mk(c)).id;
    await mkUser(prisma, 'admin@lv.test', Role.ADMIN_HR);
    await mkUser(prisma, 'e1@lv.test', Role.EMPLOYEE, ids.E01);
    await mkUser(prisma, 'e2@lv.test', Role.EMPLOYEE, ids.E02);
    await mkUser(prisma, 'mgr@lv.test', Role.MANAGER, ids.M01);
    await mkUser(prisma, 'noemp@lv.test', Role.EMPLOYEE);
    for (const [k, e] of [
      ['admin', 'admin'],
      ['e1', 'e1'],
      ['e2', 'e2'],
      ['mgr', 'mgr'],
      ['noemp', 'noemp'],
    ]) {
      tok[k] = (await login(app, `${e}@lv.test`)).body.accessToken;
    }
    annual = (await prisma.leaveType.create({ data: { name: 'Phép năm', deductsBalance: true } }))
      .id;
    sick = (await prisma.leaveType.create({ data: { name: 'Nghỉ ốm', deductsBalance: false } })).id;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  describe('loại nghỉ', () => {
    it('ai đăng nhập cũng xem; chỉ ADMIN_HR ghi', async () => {
      await http().get('/api/leave-types').expect(401);
      const l = await http().get('/api/leave-types').set(auth('e1')).expect(200);
      expect(l.body).toHaveLength(2);
      await http()
        .post('/api/leave-types')
        .set(auth('e1'))
        .send({ name: 'X', deductsBalance: false })
        .expect(403);
      const c = await http()
        .post('/api/leave-types')
        .set(auth('admin'))
        .send({ name: 'Thai sản', deductsBalance: false })
        .expect(201);
      await http()
        .post('/api/leave-types')
        .set(auth('admin'))
        .send({ name: 'Thai sản', deductsBalance: true })
        .expect(400);
      await http()
        .post('/api/leave-types')
        .set(auth('admin'))
        .send({ name: null, deductsBalance: true })
        .expect(400);
      const u = await http()
        .patch(`/api/leave-types/${c.body.id}`)
        .set(auth('admin'))
        .send({ deductsBalance: true })
        .expect(200);
      expect(u.body.deductsBalance).toBe(true);
      await http()
        .patch(`/api/leave-types/${c.body.id}`)
        .set(auth('admin'))
        .send({ name: null })
        .expect(400);
      await http().delete(`/api/leave-types/${c.body.id}`).set(auth('admin')).expect(204);
      await http().delete(`/api/leave-types/${c.body.id}`).set(auth('admin')).expect(404);
    });
    it('không xóa được loại nghỉ đã có đơn', async () => {
      const r = await create('e2', {
        typeId: sick,
        fromDate: '2026-11-02',
        toDate: '2026-11-02',
      }).expect(201);
      await http().delete(`/api/leave-types/${sick}`).set(auth('admin')).expect(400);
      await http().post(`/api/leave-requests/${r.body.id}/cancel`).set(auth('e2')).expect(200);
    });
  });

  describe('quỹ phép', () => {
    it('tự tạo 12 ngày lần đầu truy cập', async () => {
      const b = await http().get('/api/leave-balances/me?year=2026').set(auth('e1')).expect(200);
      expect(b.body).toMatchObject({
        year: 2026,
        totalDays: 12,
        usedDays: 0,
        pendingDays: 0,
        remainingDays: 12,
      });
    });
    it('tài khoản chưa gắn nhân viên → 400', async () => {
      await http().get('/api/leave-balances/me').set(auth('noemp')).expect(400);
    });
    it('phân quyền xem theo nhân viên; chỉ ADMIN_HR sửa/liệt kê', async () => {
      await http()
        .get(`/api/leave-balances/employee/${ids.E01}?year=2026`)
        .set(auth('e1'))
        .expect(200);
      await http()
        .get(`/api/leave-balances/employee/${ids.E01}?year=2026`)
        .set(auth('e2'))
        .expect(404);
      await http()
        .get(`/api/leave-balances/employee/${ids.E01}?year=2026`)
        .set(auth('admin'))
        .expect(200);
      await http().get('/api/leave-balances').set(auth('e1')).expect(403);
      await http()
        .patch(`/api/leave-balances/employee/${ids.E01}`)
        .set(auth('e1'))
        .send({ year: 2026, totalDays: 99 })
        .expect(403);
      const l = await http().get('/api/leave-balances?year=2026').set(auth('admin')).expect(200);
      expect(l.body.items.length).toBe(3);
    });
    it('ADMIN_HR điều chỉnh; giá trị sai → 400', async () => {
      const r = await http()
        .patch(`/api/leave-balances/employee/${ids.E02}`)
        .set(auth('admin'))
        .send({ year: 2026, totalDays: 14.5 })
        .expect(200);
      expect(r.body.totalDays).toBe(14.5);
      await http()
        .patch(`/api/leave-balances/employee/${ids.E02}`)
        .set(auth('admin'))
        .send({ year: 2026, totalDays: -1 })
        .expect(400);
      await http()
        .patch(`/api/leave-balances/employee/${ids.E02}`)
        .set(auth('admin'))
        .send({ year: 2026, totalDays: 1.25 })
        .expect(400);
    });
  });

  describe('tạo/hủy đơn', () => {
    it('tạo đơn: tính ngày bỏ cuối tuần; xem trước khớp', async () => {
      const pv = await http()
        .post('/api/leave-requests/preview')
        .set(auth('e1'))
        .send(body({ fromDate: '2026-12-25', toDate: '2026-12-28' }))
        .expect(200);
      expect(pv.body).toMatchObject({ days: 2, exceedsBalance: false, exceedDays: 0 });
      const r = await create('e1', { fromDate: '2026-12-25', toDate: '2026-12-28' }).expect(201);
      expect(r.body).toMatchObject({
        status: 'PENDING',
        days: 2,
        fromDate: '2026-12-25',
        exceedsBalance: false,
      });
      const b = await http().get('/api/leave-balances/me?year=2026').set(auth('e1')).expect(200);
      expect(b.body).toMatchObject({ pendingDays: 2, remainingDays: 12 });
      const mine = await http().get('/api/leave-requests/mine').set(auth('e1')).expect(200);
      expect(mine.body).toHaveLength(1);
      const other = await http().get('/api/leave-requests/mine').set(auth('e2')).expect(200);
      expect(other.body.map((x: { id: string }) => x.id)).not.toContain(r.body.id);
    });
    it('nửa ngày = 0,5; nửa ngày nhiều ngày → 400', async () => {
      const r = await create('e1', {
        fromDate: '2026-11-03',
        toDate: '2026-11-03',
        halfDay: 'MORNING',
        typeId: sick,
      }).expect(201);
      expect(r.body.days).toBe(0.5);
      await create('e1', {
        fromDate: '2026-11-09',
        toDate: '2026-11-10',
        halfDay: 'MORNING',
      }).expect(400);
    });
    it('chỉ T7–CN, to < from, ngày sai, loại nghỉ không tồn tại → 400', async () => {
      await create('e1', { fromDate: '2026-12-26', toDate: '2026-12-27' }).expect(400);
      await create('e1', { fromDate: '2026-11-11', toDate: '2026-11-10' }).expect(400);
      await create('e1', { fromDate: '2026-02-30', toDate: '2026-03-02' }).expect(400);
      await create('e1', {
        typeId: '00000000-0000-4000-8000-000000000000',
        fromDate: '2026-10-05',
        toDate: '2026-10-05',
      }).expect(400);
      await create('noemp').expect(400);
    });
    it('đơn vắt năm → 400', async () => {
      await create('e1', { fromDate: '2026-12-30', toDate: '2027-01-04' }).expect(400);
    });
    it('đơn trùng ngày PENDING/APPROVED → 400; trùng với đơn đã hủy thì được', async () => {
      await create('e2', { fromDate: '2026-10-05', toDate: '2026-10-07' }).expect(201);
      await create('e2', { fromDate: '2026-10-07', toDate: '2026-10-09' }).expect(400);
      const ok = await create('e2', { fromDate: '2026-10-08', toDate: '2026-10-09' }).expect(201);
      await http().post(`/api/leave-requests/${ok.body.id}/cancel`).set(auth('e2')).expect(200);
      await create('e2', { fromDate: '2026-10-08', toDate: '2026-10-09' }).expect(201);
      // người khác cùng ngày không bị chặn
      await create('e1', { fromDate: '2026-10-05', toDate: '2026-10-07' }).expect(201);
    });
    it('vượt quỹ vẫn tạo được, exceedsBalance=true, phép còn lại có thể âm', async () => {
      await prisma.leaveBalance
        .update({
          where: { employeeId_year: { employeeId: ids.M01, year: 2026 } },
          data: { totalDays: 1 },
        })
        .catch(() =>
          prisma.leaveBalance.create({ data: { employeeId: ids.M01, year: 2026, totalDays: 1 } }),
        );
      const pv = await http()
        .post('/api/leave-requests/preview')
        .set(auth('mgr'))
        .send(body({ fromDate: '2026-09-07', toDate: '2026-09-09' }))
        .expect(200);
      expect(pv.body).toMatchObject({ days: 3, exceedsBalance: true, exceedDays: 2 });
      const r = await create('mgr', { fromDate: '2026-09-07', toDate: '2026-09-09' }).expect(201);
      expect(r.body).toMatchObject({ exceedsBalance: true, exceedDays: 2 });
      // duyệt giả lập (T7 chưa có) → remaining âm
      await prisma.leaveRequest.update({ where: { id: r.body.id }, data: { status: 'APPROVED' } });
      const b = await http().get('/api/leave-balances/me?year=2026').set(auth('mgr')).expect(200);
      expect(b.body).toMatchObject({ usedDays: 3, remainingDays: -2 });
      const mine = await http().get('/api/leave-requests/mine').set(auth('mgr')).expect(200);
      expect(mine.body[0]).toMatchObject({ status: 'APPROVED', exceedsBalance: true });
    });
    it('loại không trừ quỹ không tính vào phép và không bị cờ vượt', async () => {
      const r = await create('mgr', {
        typeId: sick,
        fromDate: '2026-08-03',
        toDate: '2026-08-07',
      }).expect(201);
      expect(r.body.exceedsBalance).toBe(false);
    });
    it('hủy đơn PENDING của mình', async () => {
      const r = await create('e1', { fromDate: '2026-07-06', toDate: '2026-07-06' }).expect(201);
      const c = await http()
        .post(`/api/leave-requests/${r.body.id}/cancel`)
        .set(auth('e1'))
        .expect(200);
      expect(c.body.status).toBe('CANCELLED');
      await http().post(`/api/leave-requests/${r.body.id}/cancel`).set(auth('e1')).expect(400);
    });
    it('không hủy được đơn người khác (403) hay đơn đã duyệt (400); id lạ → 404', async () => {
      const r = await create('e1', { fromDate: '2026-06-01', toDate: '2026-06-01' }).expect(201);
      await http().post(`/api/leave-requests/${r.body.id}/cancel`).set(auth('e2')).expect(403);
      await http().post(`/api/leave-requests/${r.body.id}/cancel`).set(auth('admin')).expect(400);
      await prisma.leaveRequest.update({ where: { id: r.body.id }, data: { status: 'APPROVED' } });
      await http().post(`/api/leave-requests/${r.body.id}/cancel`).set(auth('e1')).expect(400);
      await http()
        .post('/api/leave-requests/00000000-0000-4000-8000-000000000000/cancel')
        .set(auth('e1'))
        .expect(404);
      await http().post('/api/leave-requests/abc/cancel').set(auth('e1')).expect(404);
    });
  });

  describe('seed', () => {
    it('idempotent và không hồi sinh dữ liệu đã xóa', async () => {
      await prisma.leaveRequest.deleteMany();
      await prisma.leaveBalance.deleteMany();
      await prisma.leaveType.deleteMany();
      await prisma.employee.deleteMany();
      await seedOrg(prisma);
      await seedEmployeeProfiles(prisma);
      const now = new Date('2026-06-10T00:00:00Z');
      await seedLeave(prisma, now);
      await seedLeave(prisma, now);
      expect(await prisma.leaveType.count()).toBe(4);
      expect(await prisma.leaveRequest.count()).toBe(5);
      expect(await prisma.leaveRequest.count({ where: { status: 'APPROVED' } })).toBe(2);
      const emps = await prisma.employee.count({ where: { status: 'DANG_LAM' } });
      expect(await prisma.leaveBalance.count()).toBe(emps);
      await prisma.leaveType.deleteMany({ where: { name: 'Không lương' } });
      await seedLeave(prisma, now);
      expect(await prisma.leaveType.count()).toBe(3);
    });

    it.each([
      '2026-12-25',
      '2027-01-05',
      '2027-01-01',
      '2026-06-10',
      '2026-12-31',
      '2029-12-24',
      '2029-12-27',
      '2029-12-31',
      '2030-12-23',
      '2030-12-30',
      '2030-12-31',
    ])('luôn đủ đơn mẫu khi chạy ngày %s', async (d) => {
      await prisma.leaveRequest.deleteMany();
      await prisma.leaveBalance.deleteMany();
      await prisma.leaveType.deleteMany();
      await seedLeave(prisma, new Date(`${d}T00:00:00Z`));
      const year = Number(d.slice(0, 4));
      const all = await prisma.leaveRequest.findMany({ include: { type: true } });
      const by = (st: string) => all.filter((r) => r.status === st);
      expect(by('APPROVED').filter((r) => r.type.deductsBalance).length).toBeGreaterThanOrEqual(1);
      expect(by('REJECTED').length).toBeGreaterThanOrEqual(1);
      expect(by('PENDING').length).toBeGreaterThanOrEqual(1);
      for (const r of all) {
        expect(r.fromDate.getUTCFullYear()).toBe(year);
        expect(r.toDate.getUTCFullYear()).toBe(year);
      }
      const today = new Date(`${d}T00:00:00Z`);
      if (today.getUTCDay() >= 1 && today.getUTCDay() <= 5) {
        expect(by('APPROVED').some((r) => r.fromDate <= today && r.toDate >= today)).toBe(true);
      }
      const n = await prisma.leaveRequest.count();
      await seedLeave(prisma, new Date(`${d}T00:00:00Z`));
      expect(await prisma.leaveRequest.count()).toBe(n);
    });
  });
});
