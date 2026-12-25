import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { seedEmployeeProfiles, seedOrg } from '../src/seed';
import { configureApp } from '../src/setup';
import { resetDb } from './helpers';

describe('Hồ sơ nhân viên (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const http = () => request(app.getHttpServer());
  const tokens: Record<string, string> = {};
  const auth = (k: string) => ({ Authorization: `Bearer ${tokens[k]}` });
  const ids: Record<string, string> = {};

  async function emp(code: string, extra: Record<string, unknown> = {}) {
    const e = await prisma.employee.create({
      data: {
        employeeCode: code,
        fullName: `NV ${code}`,
        nationalId: `CCCD-${code}`,
        bankAccount: `BANK-${code}`,
        ...extra,
      },
    });
    ids[code] = e.id;
    return e;
  }
  async function user(key: string, role: Role, employeeId?: string) {
    const hash = await bcrypt.hash('Pass@12345', 4);
    await prisma.user.create({
      data: { email: `${key}@emp.test`, passwordHash: hash, role, employeeId },
    });
  }

  beforeAll(async () => {
    await resetDb(prisma);
    await prisma.user.deleteMany();
    await prisma.assetAssignment.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.department.deleteMany();
    await prisma.position.deleteMany();
    const dA = await prisma.department.create({ data: { name: 'Phòng A' } });
    const dB = await prisma.department.create({ data: { name: 'Phòng B' } });
    const mgr = await emp('M01', { departmentId: dA.id });
    await prisma.department.update({ where: { id: dA.id }, data: { headId: mgr.id } });
    await emp('A01', { departmentId: dA.id }); // cùng phòng do M01 làm trưởng
    await emp('B01', { departmentId: dB.id, managerId: mgr.id }); // báo cáo trực tiếp, khác phòng
    await emp('B02', { departmentId: dB.id }); // ngoài phạm vi
    await emp('E01', { departmentId: dB.id });
    await user('admin', Role.ADMIN_HR);
    await user('manager', Role.MANAGER, ids.M01);
    await user('employee', Role.EMPLOYEE, ids.E01);
    await user('noemp', Role.EMPLOYEE);
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    for (const k of ['admin', 'manager', 'employee', 'noemp']) {
      const res = await http()
        .post('/api/auth/login')
        .send({ email: `${k}@emp.test`, password: 'Pass@12345' })
        .expect(200);
      tokens[k] = res.body.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('chưa đăng nhập → 401', async () => {
    await http().get('/api/employees').expect(401);
  });

  describe('phạm vi theo vai trò', () => {
    it('EMPLOYEE xem hồ sơ người khác → 404, xem bản thân OK kèm CCCD', async () => {
      await http().get(`/api/employees/${ids.B02}`).set(auth('employee')).expect(404);
      const me = await http().get(`/api/employees/${ids.E01}`).set(auth('employee')).expect(200);
      expect(me.body.nationalId).toBe('CCCD-E01');
      expect(me.body.bankAccount).toBe('BANK-E01');
    });

    it('EMPLOYEE list chỉ thấy bản thân; không có hồ sơ → rỗng', async () => {
      const res = await http().get('/api/employees').set(auth('employee')).expect(200);
      expect(res.body.items.map((e: { employeeCode: string }) => e.employeeCode)).toEqual(['E01']);
      const none = await http().get('/api/employees').set(auth('noemp')).expect(200);
      expect(none.body.total).toBe(0);
    });

    it('MANAGER chỉ thấy phạm vi: bản thân + phòng mình + báo cáo trực tiếp', async () => {
      const res = await http().get('/api/employees').set(auth('manager')).expect(200);
      const codes = res.body.items.map((e: { employeeCode: string }) => e.employeeCode);
      expect(codes).toEqual(['A01', 'B01', 'M01']);
      await http().get(`/api/employees/${ids.B02}`).set(auth('manager')).expect(404);
      await http().get(`/api/employees/${ids.B01}`).set(auth('manager')).expect(200);
    });

    it('MANAGER không nhận CCCD / tài khoản ngân hàng của người khác, nhưng thấy của mình', async () => {
      const list = await http().get('/api/employees').set(auth('manager')).expect(200);
      for (const e of list.body.items) {
        if (e.employeeCode === 'M01') continue;
        expect(e).not.toHaveProperty('nationalId');
        expect(e).not.toHaveProperty('bankAccount');
      }
      const one = await http().get(`/api/employees/${ids.A01}`).set(auth('manager')).expect(200);
      expect(JSON.stringify(one.body)).not.toMatch(/CCCD-|BANK-/);
      const self = await http().get(`/api/employees/${ids.M01}`).set(auth('manager')).expect(200);
      expect(self.body.nationalId).toBe('CCCD-M01');
    });

    it('ADMIN_HR thấy tất cả kèm CCCD/ngân hàng', async () => {
      const res = await http().get('/api/employees').set(auth('admin')).expect(200);
      expect(res.body.total).toBe(5);
      expect(res.body.items[0].nationalId).toBeDefined();
    });

    it('MANAGER/EMPLOYEE không được ghi → 403', async () => {
      for (const k of ['manager', 'employee']) {
        await http()
          .post('/api/employees')
          .set(auth(k))
          .send({ employeeCode: 'X', fullName: 'X' })
          .expect(403);
        await http()
          .patch(`/api/employees/${ids.A01}`)
          .set(auth(k))
          .send({ fullName: 'X' })
          .expect(403);
        await http()
          .post(`/api/employees/${ids.A01}/terminate`)
          .set(auth(k))
          .send({ terminationDate: '2026-12-01' })
          .expect(403);
        await http().get('/api/employees/options').set(auth(k)).expect(403);
      }
    });
  });

  describe('CRUD (ADMIN_HR)', () => {
    let id: string;
    it('tạo nhân viên; trùng mã → 400; thiếu họ tên → 400', async () => {
      const res = await http()
        .post('/api/employees')
        .set(auth('admin'))
        .send({
          employeeCode: ' N99 ',
          fullName: 'Nguyễn Test',
          gender: 'NU',
          dateOfBirth: '1995-05-05',
          startDate: '2026-01-02',
          employmentType: 'THU_VIEC',
          email: 'n99@x.vn',
          nationalId: '012345678901',
        })
        .expect(201);
      id = res.body.id;
      expect(res.body).toMatchObject({
        employeeCode: 'N99',
        status: 'DANG_LAM',
        dateOfBirth: '1995-05-05',
        startDate: '2026-01-02',
        employmentType: 'THU_VIEC',
      });
      const dup = await http()
        .post('/api/employees')
        .set(auth('admin'))
        .send({ employeeCode: 'N99', fullName: 'Khác' })
        .expect(400);
      expect(dup.body.message).toBe('Mã nhân viên đã tồn tại');
      await http()
        .post('/api/employees')
        .set(auth('admin'))
        .send({ employeeCode: 'N98' })
        .expect(400);
      await http()
        .post('/api/employees')
        .set(auth('admin'))
        .send({ employeeCode: 'N98', fullName: 'A', startDate: '2026-02-31' })
        .expect(400);
      await http()
        .post('/api/employees')
        .set(auth('admin'))
        .send({ employeeCode: 'N98', fullName: 'A', email: 'sai' })
        .expect(400);
    });

    it('sửa; trùng mã khi sửa → 400; tự làm quản lý / vòng lặp → 400; không đổi status qua PATCH', async () => {
      const res = await http()
        .patch(`/api/employees/${id}`)
        .set(auth('admin'))
        .send({ fullName: 'Tên Mới', phone: '0900000000', status: 'DA_NGHI' })
        .expect(200);
      expect(res.body).toMatchObject({
        fullName: 'Tên Mới',
        phone: '0900000000',
        status: 'DANG_LAM',
      });
      await http()
        .patch(`/api/employees/${id}`)
        .set(auth('admin'))
        .send({ employeeCode: 'M01' })
        .expect(400);
      await http()
        .patch(`/api/employees/${id}`)
        .set(auth('admin'))
        .send({ managerId: id })
        .expect(400);
      await http()
        .patch(`/api/employees/${ids.A01}`)
        .set(auth('admin'))
        .send({ managerId: id })
        .expect(200);
      await http()
        .patch(`/api/employees/${id}`)
        .set(auth('admin'))
        .send({ managerId: ids.A01 })
        .expect(400);
      await http()
        .patch(`/api/employees/${id}`)
        .set(auth('admin'))
        .send({ fullName: null })
        .expect(400);
      await http().get(`/api/employees/khong-phai-uuid`).set(auth('admin')).expect(404);
    });

    it('cho nghỉ việc: set trạng thái + ngày; vẫn xem được; không nghỉ lần 2; ngày trước ngày vào làm → 400; không có DELETE', async () => {
      await http()
        .post(`/api/employees/${id}/terminate`)
        .set(auth('admin'))
        .send({ terminationDate: '2025-12-31' })
        .expect(400);
      await http().post(`/api/employees/${id}/terminate`).set(auth('admin')).send({}).expect(400);
      const res = await http()
        .post(`/api/employees/${id}/terminate`)
        .set(auth('admin'))
        .send({ terminationDate: '2026-12-20' })
        .expect(200);
      expect(res.body).toMatchObject({ status: 'DA_NGHI', terminationDate: '2026-12-20' });
      await http()
        .post(`/api/employees/${id}/terminate`)
        .set(auth('admin'))
        .send({ terminationDate: '2026-12-21' })
        .expect(400);
      await http().get(`/api/employees/${id}`).set(auth('admin')).expect(200);
      await http().delete(`/api/employees/${id}`).set(auth('admin')).expect(404);
    });
  });

  describe('danh sách: tìm, lọc, phân trang', () => {
    it('tìm theo mã/họ tên/SĐT/email (không phân biệt hoa thường)', async () => {
      const r1 = await http()
        .get('/api/employees')
        .query({ q: 'a01' })
        .set(auth('admin'))
        .expect(200);
      expect(r1.body.items.map((e: { employeeCode: string }) => e.employeeCode)).toEqual(['A01']);
      const r2 = await http()
        .get('/api/employees')
        .query({ q: 'tên mới' })
        .set(auth('admin'))
        .expect(200);
      expect(r2.body.total).toBe(1);
      const r3 = await http()
        .get('/api/employees')
        .query({ q: '0900000000' })
        .set(auth('admin'))
        .expect(200);
      expect(r3.body.total).toBe(1);
      const r4 = await http()
        .get('/api/employees')
        .query({ q: 'n99@X.vn' })
        .set(auth('admin'))
        .expect(200);
      expect(r4.body.total).toBe(1);
    });

    it('lọc phòng ban và trạng thái', async () => {
      const dB = await prisma.department.findUnique({ where: { name: 'Phòng B' } });
      const r = await http()
        .get('/api/employees')
        .query({ departmentId: dB!.id })
        .set(auth('admin'))
        .expect(200);
      expect(r.body.total).toBe(3);
      const s = await http()
        .get('/api/employees')
        .query({ status: 'DA_NGHI' })
        .set(auth('admin'))
        .expect(200);
      expect(s.body.items.map((e: { employeeCode: string }) => e.employeeCode)).toEqual(['N99']);
      await http().get('/api/employees').query({ status: 'X' }).set(auth('admin')).expect(400);
    });

    it('phân trang offset', async () => {
      const p1 = await http()
        .get('/api/employees')
        .query({ page: 1, pageSize: 2 })
        .set(auth('admin'))
        .expect(200);
      const p3 = await http()
        .get('/api/employees')
        .query({ page: 3, pageSize: 2 })
        .set(auth('admin'))
        .expect(200);
      expect(p1.body).toMatchObject({ total: 6, page: 1, pageSize: 2 });
      expect(p1.body.items).toHaveLength(2);
      expect(p3.body.items).toHaveLength(2);
      await http().get('/api/employees').query({ page: 0 }).set(auth('admin')).expect(400);
      await http().get('/api/employees').query({ pageSize: 1000 }).set(auth('admin')).expect(400);
    });
  });

  it('seed hồ sơ: ~10 nhân viên, có quản lý, idempotent', async () => {
    await prisma.user.deleteMany();
    await prisma.assetAssignment.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.department.deleteMany();
    await prisma.position.deleteMany();
    await seedOrg(prisma);
    await seedEmployeeProfiles(prisma);
    await seedEmployeeProfiles(prisma);
    expect(await prisma.employee.count()).toBe(10);
    expect(await prisma.employee.count({ where: { managerId: { not: null } } })).toBe(9);
  });
});
