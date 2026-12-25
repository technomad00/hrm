import { INestApplication } from '@nestjs/common';
import { PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { createApp, login, mkUser, resetDb } from './helpers';

const vnToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const addDays = (s: string, n: number) =>
  new Date(d(s).getTime() + n * 86_400_000).toISOString().slice(0, 10);

describe('Trang của tôi + Dashboard (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const http = () => request(app.getHttpServer());
  const tok: Record<string, string> = {};
  const auth = (k: string) => ({ Authorization: `Bearer ${tok[k]}` });
  const ids: Record<string, string> = {};
  const today = vnToday();
  const month = today.slice(0, 7);
  const lastMonth = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 15))
    .toISOString()
    .slice(0, 10);

  beforeAll(async () => {
    await resetDb(prisma);
    await prisma.leaveRequest.deleteMany();
    await prisma.leaveBalance.deleteMany();
    await prisma.leaveType.deleteMany();
    await prisma.user.deleteMany();
    await prisma.assetAssignment.deleteMany();
    await prisma.asset.deleteMany();
    await prisma.assetCategory.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.department.deleteMany();
    await prisma.position.deleteMany();
    app = await createApp();

    const depA = await prisma.department.create({ data: { name: 'Kỹ thuật' } });
    const depB = await prisma.department.create({ data: { name: 'Kinh doanh' } });
    await prisma.department.create({ data: { name: 'Trống' } });
    const mk = (code: string, extra: Record<string, unknown> = {}) =>
      prisma.employee.create({
        data: { employeeCode: code, fullName: `NV ${code}`, startDate: d(lastMonth), ...extra },
      });
    ids.ADM = (await mk('ADM', { departmentId: depA.id })).id;
    ids.MGR = (await mk('MGR', { departmentId: depA.id })).id;
    ids.E1 = (
      await mk('E1', {
        departmentId: depA.id,
        phone: '0900000001',
        nationalId: '012345678901',
        bankAccount: 'VCB 123',
        startDate: d(`${month}-01`), // vào làm trong tháng
      })
    ).id;
    ids.E2 = (await mk('E2', { departmentId: depB.id })).id;
    ids.E3 = (await mk('E3')).id; // không phòng ban
    ids.OLD = (
      await mk('OLD', {
        departmentId: depB.id,
        status: 'DA_NGHI',
        terminationDate: d(`${month}-01`), // nghỉ việc trong tháng
      })
    ).id;
    await mk('OLD2', {
      status: 'DA_NGHI',
      terminationDate: d(lastMonth), // nghỉ tháng trước: không tính
    });
    await mkUser(prisma, 'adm@me.test', Role.ADMIN_HR, ids.ADM);
    await mkUser(prisma, 'mgr@me.test', Role.MANAGER, ids.MGR);
    await mkUser(prisma, 'e1@me.test', Role.EMPLOYEE, ids.E1);
    await mkUser(prisma, 'e2@me.test', Role.EMPLOYEE, ids.E2);
    await mkUser(prisma, 'nolink@me.test', Role.EMPLOYEE);
    for (const [k, e] of [
      ['adm', 'adm@me.test'],
      ['mgr', 'mgr@me.test'],
      ['e1', 'e1@me.test'],
      ['e2', 'e2@me.test'],
      ['nolink', 'nolink@me.test'],
    ]) {
      tok[k] = (await login(app, e)).body.accessToken;
    }

    const cat = await prisma.assetCategory.create({ data: { name: 'Laptop' } });
    const asset = (code: string, status: string, price: number | null, extra = {}) =>
      prisma.asset.create({
        data: {
          code,
          name: `Máy ${code}`,
          categoryId: cat.id,
          status: status as never,
          purchasePrice: price,
          ...extra,
        },
      });
    await asset('TS-1', 'IN_USE', 10_000_000, {
      currentHolderId: ids.E1,
      warrantyUntil: d(addDays(today, 10)), // sắp hết BH
    });
    await asset('TS-2', 'IN_STOCK', 5_000_000, { warrantyUntil: d(addDays(today, 31)) });
    await asset('TS-3', 'REPAIRING', 2_000_000, { warrantyUntil: d(addDays(today, -1)) });
    await asset('TS-4', 'DISPOSED', 100_000_000); // loại khỏi tổng giá trị
    await asset('TS-5', 'LOST', 50_000_000); // loại khỏi tổng giá trị
    await asset('TS-6', 'IN_USE', null, { currentHolderId: ids.E2 });

    const type = await prisma.leaveType.create({ data: { name: 'Phép năm' } });
    const lr = (emp: string, status: string, from: string, to: string) =>
      prisma.leaveRequest.create({
        data: {
          employeeId: ids[emp],
          typeId: type.id,
          fromDate: d(from),
          toDate: d(to),
          days: 1,
          status: status as never,
        },
      });
    await lr('E1', 'PENDING', addDays(today, 30), addDays(today, 30));
    await lr('E2', 'PENDING', addDays(today, 40), addDays(today, 40));
    await lr('E2', 'APPROVED', today, today); // nghỉ hôm nay
    await lr('E3', 'REJECTED', today, today); // không tính
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  describe('GET /dashboard', () => {
    it('chưa đăng nhập → 401; EMPLOYEE/MANAGER → 403', async () => {
      await http().get('/api/dashboard').expect(401);
      await http().get('/api/dashboard').set(auth('e1')).expect(403);
      await http().get('/api/dashboard').set(auth('mgr')).expect(403);
    });

    it('ADMIN_HR nhận đủ số liệu trong 1 lần gọi', async () => {
      const res = await http().get('/api/dashboard').set(auth('adm')).expect(200);
      const b = res.body;
      expect(b.employees.active).toBe(5);
      const dept = Object.fromEntries(
        b.employees.byDepartment.map((x: { name: string; count: number }) => [x.name, x.count]),
      );
      expect(dept).toEqual({
        'Kỹ thuật': 3,
        'Kinh doanh': 1,
        Trống: 0,
        'Chưa có phòng ban': 1,
      });
      expect(b.employees.month).toBe(month);
      expect(b.employees.joinedThisMonth).toBe(1);
      expect(b.employees.leftThisMonth).toBe(1);

      expect(b.assets.total).toBe(6);
      const st = Object.fromEntries(
        b.assets.byStatus.map((x: { status: string; count: number }) => [x.status, x.count]),
      );
      expect(st).toMatchObject({ IN_USE: 2, IN_STOCK: 1, REPAIRING: 1, DISPOSED: 1, LOST: 1 });
      expect(b.assets.totalValue).toBe(17_000_000);
      expect(b.assets.warrantyExpiringSoon).toBe(1);

      expect(b.leave.pendingRequests).toBe(2);
      expect(b.leave.onLeaveToday).toHaveLength(1);
      expect(b.leave.onLeaveToday[0].employee.employeeCode).toBe('E2');
    });
  });

  describe('GET /me & PATCH /me/profile', () => {
    it('nhân viên thấy hồ sơ (kèm CCCD, ngân hàng), thiết bị và số dư phép của mình', async () => {
      const res = await http().get('/api/me').set(auth('e1')).expect(200);
      expect(res.body.profile.employeeCode).toBe('E1');
      expect(res.body.profile.nationalId).toBe('012345678901');
      expect(res.body.profile.bankAccount).toBe('VCB 123');
      expect(res.body.assets.map((a: { code: string }) => a.code)).toEqual(['TS-1']);
      expect(res.body.leave.balance.remainingDays).toBe(12);
      expect(res.body.leave.pendingRequests).toBe(1);
    });

    it('không thấy tài sản/dữ liệu của người khác; tài khoản chưa gắn hồ sơ → 400', async () => {
      const res = await http().get('/api/me').set(auth('e2')).expect(200);
      expect(res.body.assets.map((a: { code: string }) => a.code)).toEqual(['TS-6']);
      await http().get('/api/me').set(auth('nolink')).expect(400);
      await http().get('/api/me').expect(401);
    });

    it('sửa được SĐT và địa chỉ', async () => {
      const res = await http()
        .patch('/api/me/profile')
        .set(auth('e1'))
        .send({ phone: '0911222333', address: '1 Lê Lợi' })
        .expect(200);
      expect(res.body.phone).toBe('0911222333');
      expect(res.body.address).toBe('1 Lê Lợi');
    });

    it('trường khác (phòng ban, mã NV, CCCD) bị bỏ qua, không đổi dữ liệu', async () => {
      const dep = await prisma.department.findFirstOrThrow({ where: { name: 'Kinh doanh' } });
      const res = await http()
        .patch('/api/me/profile')
        .set(auth('e1'))
        .send({
          phone: '0922333444',
          departmentId: dep.id,
          employeeCode: 'HACK',
          nationalId: '999',
          status: 'DA_NGHI',
        })
        .expect(200);
      expect(res.body.phone).toBe('0922333444');
      const row = await prisma.employee.findUniqueOrThrow({ where: { id: ids.E1 } });
      expect(row.departmentId).not.toBe(dep.id);
      expect(row.employeeCode).toBe('E1');
      expect(row.nationalId).toBe('012345678901');
      expect(row.status).toBe('DANG_LAM');
    });

    it('SĐT quá dài → 400; chỉ sửa hồ sơ của chính mình', async () => {
      await http()
        .patch('/api/me/profile')
        .set(auth('e1'))
        .send({ phone: '1'.repeat(21) })
        .expect(400);
      await http().patch('/api/me/profile').set(auth('e2')).send({ phone: '0333' }).expect(200);
      const e1 = await prisma.employee.findUniqueOrThrow({ where: { id: ids.E1 } });
      expect(e1.phone).toBe('0922333444');
    });
  });
});
