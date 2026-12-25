import { INestApplication } from '@nestjs/common';
import { PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { createApp, login, mkUser, resetDb } from './helpers';

const vnToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

describe('Nghỉ phép 2 – duyệt đơn (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const http = () => request(app.getHttpServer());
  const tok: Record<string, string> = {};
  const auth = (k: string) => ({ Authorization: `Bearer ${tok[k]}` });
  const ids: Record<string, string> = {};
  let annual: string;
  let unpaid: string;
  const year = Number(vnToday().slice(0, 4));
  // Các ngày làm việc trong năm hiện tại (đủ xa nhau, không trùng).
  const day = (n: number) => `${year}-03-${String(n).padStart(2, '0')}`;

  const mkReq = (emp: string, o: Record<string, unknown> = {}) =>
    prisma.leaveRequest.create({
      data: {
        employeeId: ids[emp],
        typeId: annual,
        fromDate: new Date(`${day(2)}T00:00:00Z`),
        toDate: new Date(`${day(2)}T00:00:00Z`),
        days: 1,
        ...o,
      },
    });
  const balance = async (emp: string) =>
    (await http().get(`/api/leave-balances/employee/${ids[emp]}?year=${year}`).set(auth('admin')))
      .body;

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
    const mk = (code: string, extra: Record<string, unknown> = {}) =>
      prisma.employee.create({ data: { employeeCode: code, fullName: `NV ${code}`, ...extra } });
    // M01 trưởng phòng A; M02 trưởng phòng B; L01 (vai trò EMPLOYEE) là quản lý trực tiếp của E04.
    for (const c of ['M01', 'M02', 'L01', 'ADM']) ids[c] = (await mk(c)).id;
    const depA = await prisma.department.create({ data: { name: 'A', headId: ids.M01 } });
    const depB = await prisma.department.create({ data: { name: 'B', headId: ids.M02 } });
    ids.E01 = (await mk('E01', { departmentId: depA.id, managerId: ids.M01 })).id;
    ids.E02 = (await mk('E02', { departmentId: depA.id })).id; // chỉ thuộc phòng A (M01 là trưởng phòng)
    ids.E03 = (await mk('E03', { departmentId: depB.id, managerId: ids.M02 })).id;
    ids.E04 = (await mk('E04', { managerId: ids.L01 })).id;
    await mkUser(prisma, 'admin@ap.test', Role.ADMIN_HR, ids.ADM);
    await mkUser(prisma, 'm1@ap.test', Role.MANAGER, ids.M01);
    await mkUser(prisma, 'm2@ap.test', Role.MANAGER, ids.M02);
    await mkUser(prisma, 'l1@ap.test', Role.EMPLOYEE, ids.L01);
    await mkUser(prisma, 'e1@ap.test', Role.EMPLOYEE, ids.E01);
    await mkUser(prisma, 'e3@ap.test', Role.EMPLOYEE, ids.E03);
    for (const k of ['admin', 'm1', 'm2', 'l1', 'e1', 'e3']) {
      tok[k] = (await login(app, `${k}@ap.test`)).body.accessToken;
    }
    annual = (await prisma.leaveType.create({ data: { name: 'Phép năm', deductsBalance: true } }))
      .id;
    unpaid = (
      await prisma.leaveType.create({ data: { name: 'Không lương', deductsBalance: false } })
    ).id;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('quản lý trực tiếp duyệt đơn → quỹ giảm đúng; ghi người duyệt', async () => {
    const r = await mkReq('E01', { days: 2, toDate: new Date(`${day(3)}T00:00:00Z`) });
    const before = await balance('E01');
    const res = await http()
      .post(`/api/leave-requests/${r.id}/approve`)
      .set(auth('m1'))
      .send({ note: 'OK' })
      .expect(200);
    expect(res.body.status).toBe('APPROVED');
    expect(res.body.approverNote).toBe('OK');
    const after = await balance('E01');
    expect(after.remainingDays).toBe(before.remainingDays - 2);
    expect(after.usedDays).toBe(before.usedDays + 2);
    const row = await prisma.leaveRequest.findUniqueOrThrow({ where: { id: r.id } });
    expect(row.approverId).toBe(ids.M01);
    expect(row.decidedAt).not.toBeNull();
  });

  it('trưởng phòng duyệt được đơn nhân viên trong phòng (không phải quản lý trực tiếp)', async () => {
    const r = await mkReq('E02', {
      fromDate: new Date(`${day(9)}T00:00:00Z`),
      toDate: new Date(`${day(9)}T00:00:00Z`),
    });
    await http().post(`/api/leave-requests/${r.id}/approve`).set(auth('m1')).send({}).expect(200);
  });

  it('theo quan hệ, không theo vai trò: EMPLOYEE là quản lý trực tiếp vẫn duyệt được', async () => {
    const r = await mkReq('E04', {
      fromDate: new Date(`${day(10)}T00:00:00Z`),
      toDate: new Date(`${day(10)}T00:00:00Z`),
    });
    await http().post(`/api/leave-requests/${r.id}/approve`).set(auth('l1')).send({}).expect(200);
  });

  it('ngoài phạm vi → 403; nhân viên tự duyệt → 403; đơn không tồn tại → 404', async () => {
    const r = await mkReq('E03', {
      fromDate: new Date(`${day(11)}T00:00:00Z`),
      toDate: new Date(`${day(11)}T00:00:00Z`),
    });
    await http().post(`/api/leave-requests/${r.id}/approve`).set(auth('m1')).send({}).expect(403);
    await http()
      .post(`/api/leave-requests/${r.id}/reject`)
      .set(auth('m1'))
      .send({ note: 'x' })
      .expect(403);
    await http().post(`/api/leave-requests/${r.id}/approve`).set(auth('e1')).send({}).expect(403);
    // tự duyệt đơn của mình
    await http().post(`/api/leave-requests/${r.id}/approve`).set(auth('e3')).send({}).expect(403);
    await http()
      .post('/api/leave-requests/00000000-0000-4000-8000-000000000000/approve')
      .set(auth('admin'))
      .send({})
      .expect(404);
    expect((await prisma.leaveRequest.findUniqueOrThrow({ where: { id: r.id } })).status).toBe(
      'PENDING',
    );
    // quản lý trực tiếp M02 thì duyệt được
    await http().post(`/api/leave-requests/${r.id}/approve`).set(auth('m2')).send({}).expect(200);
  });

  it('ADMIN_HR duyệt được đơn bất kỳ nhưng không tự duyệt đơn của mình', async () => {
    const mine = await mkReq('ADM', {
      fromDate: new Date(`${day(12)}T00:00:00Z`),
      toDate: new Date(`${day(12)}T00:00:00Z`),
    });
    await http()
      .post(`/api/leave-requests/${mine.id}/approve`)
      .set(auth('admin'))
      .send({})
      .expect(403);
    const r = await mkReq('E03', {
      fromDate: new Date(`${day(13)}T00:00:00Z`),
      toDate: new Date(`${day(13)}T00:00:00Z`),
    });
    await http()
      .post(`/api/leave-requests/${r.id}/approve`)
      .set(auth('admin'))
      .send({})
      .expect(200);
  });

  it('loại "Không lương" (deductsBalance=false) → quỹ không đổi', async () => {
    const r = await mkReq('E01', {
      typeId: unpaid,
      fromDate: new Date(`${day(16)}T00:00:00Z`),
      toDate: new Date(`${day(16)}T00:00:00Z`),
    });
    const before = await balance('E01');
    await http().post(`/api/leave-requests/${r.id}/approve`).set(auth('m1')).send({}).expect(200);
    expect(await balance('E01')).toEqual(before);
  });

  it('đơn đã xử lý không duyệt/từ chối lại được (400)', async () => {
    const r = await mkReq('E01', {
      fromDate: new Date(`${day(17)}T00:00:00Z`),
      toDate: new Date(`${day(17)}T00:00:00Z`),
    });
    await http().post(`/api/leave-requests/${r.id}/approve`).set(auth('m1')).send({}).expect(200);
    await http().post(`/api/leave-requests/${r.id}/approve`).set(auth('m1')).send({}).expect(400);
    await http()
      .post(`/api/leave-requests/${r.id}/reject`)
      .set(auth('m1'))
      .send({ note: 'x' })
      .expect(400);
    const c = await mkReq('E01', {
      fromDate: new Date(`${day(18)}T00:00:00Z`),
      toDate: new Date(`${day(18)}T00:00:00Z`),
      status: 'CANCELLED',
    });
    await http().post(`/api/leave-requests/${c.id}/approve`).set(auth('m1')).send({}).expect(400);
  });

  it('hai lần duyệt đồng thời chỉ một lần thành công, quỹ chỉ trừ một lần', async () => {
    const r = await mkReq('E01', {
      fromDate: new Date(`${day(19)}T00:00:00Z`),
      toDate: new Date(`${day(19)}T00:00:00Z`),
    });
    const before = await balance('E01');
    const rs = await Promise.all([
      http().post(`/api/leave-requests/${r.id}/approve`).set(auth('m1')).send({}),
      http().post(`/api/leave-requests/${r.id}/approve`).set(auth('admin')).send({}),
    ]);
    expect(rs.map((x) => x.status).sort()).toEqual([200, 400]);
    expect((await balance('E01')).remainingDays).toBe(before.remainingDays - 1);
  });

  it('từ chối: bắt buộc ghi chú, không trừ quỹ', async () => {
    const r = await mkReq('E01', {
      fromDate: new Date(`${day(20)}T00:00:00Z`),
      toDate: new Date(`${day(20)}T00:00:00Z`),
    });
    const before = await balance('E01');
    await http().post(`/api/leave-requests/${r.id}/reject`).set(auth('m1')).send({}).expect(400);
    await http()
      .post(`/api/leave-requests/${r.id}/reject`)
      .set(auth('m1'))
      .send({ note: '  ' })
      .expect(400);
    const res = await http()
      .post(`/api/leave-requests/${r.id}/reject`)
      .set(auth('m1'))
      .send({ note: 'Trùng deadline' })
      .expect(200);
    expect(res.body.status).toBe('REJECTED');
    expect(res.body.approverNote).toBe('Trùng deadline');
    const after = await balance('E01');
    expect(after.remainingDays).toBe(before.remainingDays);
    expect(after.usedDays).toBe(before.usedDays);
    expect(after.pendingDays).toBe(0);
  });

  it('vượt quỹ vẫn duyệt được, quỹ âm', async () => {
    await prisma.leaveBalance.upsert({
      where: { employeeId_year: { employeeId: ids.E02, year } },
      update: { totalDays: 1 },
      create: { employeeId: ids.E02, year, totalDays: 1 },
    });
    const r = await mkReq('E02', {
      days: 3,
      fromDate: new Date(`${day(23)}T00:00:00Z`),
      toDate: new Date(`${day(25)}T00:00:00Z`),
    });
    const list = await http().get('/api/leave-requests/pending').set(auth('m1')).expect(200);
    const item = list.body.find((x: { id: string }) => x.id === r.id);
    expect(item.exceedsBalance).toBe(true);
    expect(item.exceedDays).toBe(3); // E02 đã dùng 1 ngày ở test trước → còn 0
    const res = await http()
      .post(`/api/leave-requests/${r.id}/approve`)
      .set(auth('m1'))
      .send({})
      .expect(200);
    expect(res.body.exceedsBalance).toBe(true);
    expect((await balance('E02')).remainingDays).toBe(-3);
  });

  describe('đơn chờ tôi duyệt', () => {
    let a: string;
    let b: string;
    beforeAll(async () => {
      await prisma.leaveRequest.deleteMany();
      a = (await mkReq('E01')).id; // phạm vi M01
      b = (
        await mkReq('E03', {
          fromDate: new Date(`${day(5)}T00:00:00Z`),
          toDate: new Date(`${day(5)}T00:00:00Z`),
        })
      ).id;
      await mkReq('E04', {
        status: 'APPROVED',
        fromDate: new Date(`${day(6)}T00:00:00Z`),
        toDate: new Date(`${day(6)}T00:00:00Z`),
      });
    });
    const ids_ = async (k: string) =>
      (await http().get('/api/leave-requests/pending').set(auth(k)).expect(200)).body.map(
        (x: { id: string }) => x.id,
      );
    it('ADMIN_HR thấy mọi đơn PENDING; quản lý chỉ thấy trong phạm vi; không có ai để duyệt → rỗng', async () => {
      expect((await ids_('admin')).sort()).toEqual([a, b].sort());
      expect(await ids_('m1')).toEqual([a]);
      expect(await ids_('m2')).toEqual([b]);
      expect(await ids_('e1')).toEqual([]);
      await http().get('/api/leave-requests/pending').expect(401);
    });
    it('đơn của chính mình không nằm trong danh sách chờ tôi duyệt', async () => {
      const own = await mkReq('M01', {
        fromDate: new Date(`${day(24)}T00:00:00Z`),
        toDate: new Date(`${day(24)}T00:00:00Z`),
      });
      expect(await ids_('m1')).not.toContain(own.id);
      expect(await ids_('admin')).toContain(own.id);
    });
  });

  describe('ai nghỉ hôm nay', () => {
    const today = vnToday();
    const d = new Date(`${today}T00:00:00Z`);
    beforeAll(async () => {
      await prisma.leaveRequest.deleteMany();
      const base = { fromDate: d, toDate: d, status: 'APPROVED' as const };
      await mkReq('E01', { ...base, halfDay: 'MORNING', days: 0.5 }); // phạm vi M01
      await mkReq('E03', { ...base, halfDay: 'AFTERNOON', days: 0.5 }); // phạm vi M02
      await mkReq('E04', base); // phạm vi L01 (vai trò EMPLOYEE)
      await mkReq('E02', { ...base, status: 'PENDING' }); // chưa duyệt → không hiện
      await mkReq('M02', {
        ...base,
        fromDate: new Date(d.getTime() - 86_400_000 * 5),
        toDate: new Date(d.getTime() - 86_400_000 * 3),
      }); // đã qua
    });
    const codes = async (k: string, q = '') =>
      (await http().get(`/api/leave-requests/today${q}`).set(auth(k)).expect(200)).body;
    it('ADMIN_HR thấy tất cả, kèm nửa ngày sáng/chiều', async () => {
      const body = await codes('admin');
      expect(body.date).toBe(today);
      const by = Object.fromEntries(
        body.items.map((i: { employee: { employeeCode: string }; halfDay: string }) => [
          i.employee.employeeCode,
          i.halfDay,
        ]),
      );
      expect(by).toEqual({ E01: 'MORNING', E03: 'AFTERNOON', E04: 'NONE' });
    });
    it('MANAGER chỉ thấy nhân viên trong phạm vi; EMPLOYEE bị chặn (403)', async () => {
      const m1 = await codes('m1');
      expect(
        m1.items.map((i: { employee: { employeeCode: string } }) => i.employee.employeeCode),
      ).toEqual(['E01']);
      const m2 = await codes('m2');
      expect(
        m2.items.map((i: { employee: { employeeCode: string } }) => i.employee.employeeCode),
      ).toEqual(['E03']);
      await http().get('/api/leave-requests/today').set(auth('e1')).expect(403);
      await http().get('/api/leave-requests/today').expect(401);
    });
    it('tham số date: ngày khác không có ai nghỉ; sai định dạng → 400', async () => {
      expect((await codes('admin', `?date=${year}-01-01`)).items).toEqual([]);
      await http().get('/api/leave-requests/today?date=abc').set(auth('admin')).expect(400);
    });
  });
});
