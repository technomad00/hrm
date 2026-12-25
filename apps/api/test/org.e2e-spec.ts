import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/setup';
import { seedOrg } from '../src/seed';
import { resetDb } from './helpers';

describe('Phòng ban / chức danh + RBAC (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const tokens: Record<Role, string> = { ADMIN_HR: '', MANAGER: '', EMPLOYEE: '' };
  const http = () => request(app.getHttpServer());
  const auth = (r: Role) => ({ Authorization: `Bearer ${tokens[r]}` });

  beforeAll(async () => {
    await resetDb(prisma);
    await prisma.assetAssignment.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.department.deleteMany();
    await prisma.position.deleteMany();
    await prisma.user.deleteMany();
    const hash = await bcrypt.hash('Pass@12345', 4);
    for (const role of Object.values(Role)) {
      await prisma.user.create({
        data: { email: `${role.toLowerCase()}@org.test`, passwordHash: hash, role },
      });
    }
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    for (const role of Object.values(Role)) {
      const res = await http()
        .post('/api/auth/login')
        .send({ email: `${role.toLowerCase()}@org.test`, password: 'Pass@12345' })
        .expect(200);
      tokens[role] = res.body.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('chưa đăng nhập → 401', async () => {
    await http().get('/api/departments').expect(401);
  });

  it.each([Role.EMPLOYEE, Role.MANAGER])('%s đọc được danh sách', async (r) => {
    await http().get('/api/departments').set(auth(r)).expect(200);
    await http().get('/api/positions').set(auth(r)).expect(200);
  });

  it('EMPLOYEE gọi API ghi → 403', async () => {
    const h = auth(Role.EMPLOYEE);
    const dep = await prisma.department.create({ data: { name: 'Tạm' } });
    const pos = await prisma.position.create({ data: { name: 'Tạm' } });
    const res = await http().post('/api/departments').set(h).send({ name: 'X' }).expect(403);
    expect(res.body.message).toBe('Bạn không có quyền thực hiện thao tác này');
    await http().patch(`/api/departments/${dep.id}`).set(h).send({ name: 'Y' }).expect(403);
    await http().delete(`/api/departments/${dep.id}`).set(h).expect(403);
    await http().post('/api/positions').set(h).send({ name: 'X' }).expect(403);
    await http().patch(`/api/positions/${pos.id}`).set(h).send({ name: 'Y' }).expect(403);
    await http().delete(`/api/positions/${pos.id}`).set(h).expect(403);
    await http().post('/api/departments').set(auth(Role.MANAGER)).send({ name: 'X' }).expect(403);
    expect(await prisma.department.count({ where: { name: 'X' } })).toBe(0);
    await prisma.department.delete({ where: { id: dep.id } });
    await prisma.position.delete({ where: { id: pos.id } });
  });

  it('ADMIN_HR CRUD phòng ban với trưởng phòng', async () => {
    const h = auth(Role.ADMIN_HR);
    const emp = await prisma.employee.create({
      data: { employeeCode: 'T001', fullName: 'Trưởng Test' },
    });
    const created = await http()
      .post('/api/departments')
      .set(h)
      .send({ name: '  Marketing ', description: 'Mô tả', headId: emp.id })
      .expect(201);
    expect(created.body).toMatchObject({ name: 'Marketing', head: { id: emp.id } });
    await http().post('/api/departments').set(h).send({ name: 'Marketing' }).expect(409);
    await http().post('/api/departments').set(h).send({ name: '' }).expect(400);
    await http()
      .post('/api/departments')
      .set(h)
      .send({ name: 'Ma', headId: '11111111-1111-4111-8111-111111111111' })
      .expect(400);
    const upd = await http()
      .patch(`/api/departments/${created.body.id}`)
      .set(h)
      .send({ name: 'Marketing 2', headId: null })
      .expect(200);
    expect(upd.body).toMatchObject({ name: 'Marketing 2', head: null });
    await http().delete(`/api/departments/${created.body.id}`).set(h).expect(204);
    await http().delete(`/api/departments/${created.body.id}`).set(h).expect(404);
    await prisma.employee.delete({ where: { id: emp.id } });
  });

  it('ADMIN_HR CRUD chức danh', async () => {
    const h = auth(Role.ADMIN_HR);
    const c = await http().post('/api/positions').set(h).send({ name: 'Kế toán' }).expect(201);
    await http().post('/api/positions').set(h).send({ name: 'Kế toán' }).expect(409);
    await http()
      .patch(`/api/positions/${c.body.id}`)
      .set(h)
      .send({ description: 'KT' })
      .expect(200);
    await http().delete(`/api/positions/${c.body.id}`).set(h).expect(204);
  });

  it('PATCH phòng ban với name=null → 400; chỉ description → 200', async () => {
    const h = auth(Role.ADMIN_HR);
    const d = await http().post('/api/departments').set(h).send({ name: 'PB null' }).expect(201);
    await http().patch(`/api/departments/${d.body.id}`).set(h).send({ name: null }).expect(400);
    const ok = await http()
      .patch(`/api/departments/${d.body.id}`)
      .set(h)
      .send({ description: 'Chỉ mô tả' })
      .expect(200);
    expect(ok.body).toMatchObject({ name: 'PB null', description: 'Chỉ mô tả' });
    await http().delete(`/api/departments/${d.body.id}`).set(h).expect(204);
  });

  it('PATCH chức danh với name=null → 400; chỉ description → 200', async () => {
    const h = auth(Role.ADMIN_HR);
    const p = await http().post('/api/positions').set(h).send({ name: 'CD null' }).expect(201);
    await http().patch(`/api/positions/${p.body.id}`).set(h).send({ name: null }).expect(400);
    const ok = await http()
      .patch(`/api/positions/${p.body.id}`)
      .set(h)
      .send({ description: 'Chỉ mô tả' })
      .expect(200);
    expect(ok.body).toMatchObject({ name: 'CD null', description: 'Chỉ mô tả' });
    await http().delete(`/api/positions/${p.body.id}`).set(h).expect(204);
  });

  it('xóa phòng ban còn nhân viên → 400 tiếng Việt', async () => {
    const h = auth(Role.ADMIN_HR);
    const dep = await prisma.department.create({ data: { name: 'Có người' } });
    const emp = await prisma.employee.create({
      data: { employeeCode: 'T002', fullName: 'NV', departmentId: dep.id },
    });
    const res = await http().delete(`/api/departments/${dep.id}`).set(h).expect(400);
    expect(res.body.message).toContain('còn 1 nhân viên');
    await prisma.employee.delete({ where: { id: emp.id } });
    await http().delete(`/api/departments/${dep.id}`).set(h).expect(204);
  });

  it('xóa chức danh còn nhân viên → 400 tiếng Việt', async () => {
    const h = auth(Role.ADMIN_HR);
    const pos = await prisma.position.create({ data: { name: 'Có người' } });
    const emp = await prisma.employee.create({
      data: { employeeCode: 'T003', fullName: 'NV', positionId: pos.id },
    });
    const res = await http().delete(`/api/positions/${pos.id}`).set(h).expect(400);
    expect(res.body.message).toContain('còn 1 nhân viên');
    await prisma.employee.delete({ where: { id: emp.id } });
    await http().delete(`/api/positions/${pos.id}`).set(h).expect(204);
  });

  it('seed idempotent và không hồi sinh dữ liệu admin đã xóa', async () => {
    await prisma.assetAssignment.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.department.deleteMany();
    await prisma.position.deleteMany();
    await seedOrg(prisma);
    const count = async () => [
      await prisma.department.count(),
      await prisma.position.count(),
      await prisma.employee.count(),
    ];
    const before = await count();
    expect(before[0]).toBeGreaterThanOrEqual(4);
    await seedOrg(prisma);
    expect(await count()).toEqual(before);

    // Admin xóa chức danh, bỏ trưởng phòng, đổi tên phòng → seed lại không đổi gì.
    await prisma.position.deleteMany({ where: { name: 'Thực tập sinh' } });
    await prisma.department.updateMany({ where: { name: 'Kỹ thuật' }, data: { headId: null } });
    await prisma.department.updateMany({ where: { name: 'Nhân sự' }, data: { name: 'HR' } });
    await seedOrg(prisma);
    expect(await prisma.position.count({ where: { name: 'Thực tập sinh' } })).toBe(0);
    expect(await prisma.department.count({ where: { name: 'Nhân sự' } })).toBe(0);
    expect((await prisma.department.findFirst({ where: { name: 'Kỹ thuật' } }))?.headId).toBeNull();
  });
});
