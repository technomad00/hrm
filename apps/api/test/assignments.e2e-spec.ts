import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/setup';
import { resetDb } from './helpers';

describe('Cấp phát / thu hồi tài sản (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const tokens: Record<Role, string> = { ADMIN_HR: '', MANAGER: '', EMPLOYEE: '' };
  const http = () => request(app.getHttpServer());
  const admin: Record<string, string> = { Authorization: '' };
  const as = (r: Role) => ({ Authorization: `Bearer ${tokens[r]}` });
  let catId = '';
  let empA = '';
  let empB = '';
  let gone = '';

  const newAsset = async (name = 'Laptop thử') =>
    (await http().post('/api/assets').set(admin).send({ name, categoryId: catId }).expect(201)).body
      .id as string;

  beforeAll(async () => {
    await resetDb(prisma);
    await prisma.assetAssignment.deleteMany();
    await prisma.asset.deleteMany();
    await prisma.assetCategory.deleteMany();
    await prisma.user.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.department.deleteMany();
    await prisma.position.deleteMany();
    await prisma.$executeRaw`SELECT setval('asset_code_seq', 1, false)`;
    const hash = await bcrypt.hash('Pass@12345', 4);
    empA = (await prisma.employee.create({ data: { employeeCode: 'G001', fullName: 'Người A' } }))
      .id;
    empB = (await prisma.employee.create({ data: { employeeCode: 'G002', fullName: 'Người B' } }))
      .id;
    gone = (
      await prisma.employee.create({
        data: { employeeCode: 'G003', fullName: 'Đã nghỉ', status: 'DA_NGHI' },
      })
    ).id;
    for (const role of Object.values(Role)) {
      await prisma.user.create({
        data: {
          email: `${role.toLowerCase()}@asg.test`,
          passwordHash: hash,
          role,
          employeeId: role === 'EMPLOYEE' ? empA : role === 'MANAGER' ? empB : null,
        },
      });
    }
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    for (const role of Object.values(Role)) {
      const res = await http()
        .post('/api/auth/login')
        .send({ email: `${role.toLowerCase()}@asg.test`, password: 'Pass@12345' })
        .expect(200);
      tokens[role] = res.body.accessToken;
    }
    admin.Authorization = `Bearer ${tokens.ADMIN_HR}`;
    catId = (await http().post('/api/asset-categories').set(admin).send({ name: 'Laptop' })).body
      .id;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('cấp phát IN_STOCK → IN_USE, người giữ đúng; thu hồi → trạng thái chọn, lịch sử 2 mốc', async () => {
    const id = await newAsset();
    const r = await http()
      .post(`/api/assets/${id}/assign`)
      .set(admin)
      .send({ employeeId: empA, conditionOnAssign: 'Mới', note: 'Cấp đợt 1' })
      .expect(201);
    expect(r.body.asset.status).toBe('IN_USE');
    expect(r.body.asset.currentHolder.id).toBe(empA);
    expect(r.body.assignment.returnedAt).toBeNull();

    const held = await http().get(`/api/employees/${empA}/assets`).set(admin).expect(200);
    expect(held.body).toHaveLength(1);
    expect(held.body[0].asset.id).toBe(id);

    const back = await http()
      .post(`/api/assets/${id}/return`)
      .set(admin)
      .send({ newStatus: 'REPAIRING', conditionOnReturn: 'Vỡ góc', returnNote: 'Gửi bảo hành' })
      .expect(201);
    expect(back.body.asset.status).toBe('REPAIRING');
    expect(back.body.asset.currentHolder).toBeNull();
    expect(back.body.assignment.returnedAt).not.toBeNull();

    const hist = await http().get(`/api/assets/${id}/assignments`).set(admin).expect(200);
    expect(hist.body).toHaveLength(1);
    expect(hist.body[0]).toMatchObject({
      conditionOnAssign: 'Mới',
      conditionOnReturn: 'Vỡ góc',
      returnNote: 'Gửi bảo hành',
    });
    expect(hist.body[0].assignedAt).toBeTruthy();
    expect(hist.body[0].returnedAt).toBeTruthy();
    expect((await http().get(`/api/employees/${empA}/assets`).set(admin)).body).toHaveLength(0);

    const doc = await http()
      .get(`/api/asset-assignments/${hist.body[0].id}`)
      .set(admin)
      .expect(200);
    expect(doc.body.employee.fullName).toBe('Người A');
    expect(doc.body.asset.id).toBe(id);
  });

  it('xóa tài sản có lịch sử cấp phát → 400 và lịch sử còn nguyên', async () => {
    const id = await newAsset();
    await http().post(`/api/assets/${id}/assign`).set(admin).send({ employeeId: empA }).expect(201);
    await http()
      .post(`/api/assets/${id}/return`)
      .set(admin)
      .send({ newStatus: 'IN_STOCK' })
      .expect(201);
    const res = await http().delete(`/api/assets/${id}`).set(admin).expect(400);
    expect(res.body.message).toContain('Thanh lý');
    await http().get(`/api/assets/${id}`).set(admin).expect(200);
    const hist = await http().get(`/api/assets/${id}/assignments`).set(admin).expect(200);
    expect(hist.body).toHaveLength(1);
  });

  it('biên bản thu hồi giữ trạng thái đã chọn lúc thu hồi dù tài sản được cấp lại', async () => {
    const id = await newAsset();
    await http().post(`/api/assets/${id}/assign`).set(admin).send({ employeeId: empA }).expect(201);
    await http()
      .post(`/api/assets/${id}/return`)
      .set(admin)
      .send({ newStatus: 'REPAIRING' })
      .expect(201);
    await http().patch(`/api/assets/${id}`).set(admin).send({ status: 'IN_STOCK' }).expect(200);
    await http().post(`/api/assets/${id}/assign`).set(admin).send({ employeeId: empB }).expect(201);
    const hist = await http().get(`/api/assets/${id}/assignments`).set(admin).expect(200);
    const old = hist.body.find((h: { returnedAt: string | null }) => h.returnedAt);
    const doc = await http().get(`/api/asset-assignments/${old.id}`).set(admin).expect(200);
    expect(doc.body.statusOnReturn).toBe('REPAIRING');
    expect(doc.body.asset.status).toBe('IN_USE');
  });

  it('cấp phát tài sản đang IN_USE → 400; cấp cho nhân viên đã nghỉ → 400', async () => {
    const id = await newAsset();
    await http().post(`/api/assets/${id}/assign`).set(admin).send({ employeeId: empA }).expect(201);
    await http().post(`/api/assets/${id}/assign`).set(admin).send({ employeeId: empB }).expect(400);
    const other = await newAsset();
    await http()
      .post(`/api/assets/${other}/assign`)
      .set(admin)
      .send({ employeeId: gone })
      .expect(400);
    expect((await prisma.asset.findUniqueOrThrow({ where: { id: other } })).status).toBe(
      'IN_STOCK',
    );
  });

  it('thu hồi: trạng thái không hợp lệ / tài sản chưa cấp → 400; 404 khi không tồn tại', async () => {
    const id = await newAsset();
    await http()
      .post(`/api/assets/${id}/return`)
      .set(admin)
      .send({ newStatus: 'IN_STOCK' })
      .expect(400);
    await http().post(`/api/assets/${id}/assign`).set(admin).send({ employeeId: empA }).expect(201);
    await http()
      .post(`/api/assets/${id}/return`)
      .set(admin)
      .send({ newStatus: 'IN_USE' })
      .expect(400);
    await http().post(`/api/assets/${id}/return`).set(admin).send({}).expect(400);
    await http()
      .post(`/api/assets/${id}/return`)
      .set(admin)
      .send({ newStatus: 'IN_STOCK' })
      .expect(201);
    await http()
      .post(`/api/assets/${id}/return`)
      .set(admin)
      .send({ newStatus: 'IN_STOCK' })
      .expect(400);
    await http()
      .post('/api/assets/00000000-0000-4000-8000-000000000000/assign')
      .set(admin)
      .send({ employeeId: empA })
      .expect(404);
  });

  it('cấp phát đồng thời chỉ một yêu cầu thành công', async () => {
    const id = await newAsset();
    const rs = await Promise.all(
      [empA, empB].map((e) =>
        http().post(`/api/assets/${id}/assign`).set(admin).send({ employeeId: e }),
      ),
    );
    expect(rs.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(await prisma.assetAssignment.count({ where: { assetId: id } })).toBe(1);
  });

  it('EMPLOYEE / MANAGER gọi API cấp phát, thu hồi, lịch sử, biên bản → 403', async () => {
    const id = await newAsset();
    for (const role of [Role.EMPLOYEE, Role.MANAGER]) {
      await http()
        .post(`/api/assets/${id}/assign`)
        .set(as(role))
        .send({ employeeId: empA })
        .expect(403);
      await http()
        .post(`/api/assets/${id}/return`)
        .set(as(role))
        .send({ newStatus: 'IN_STOCK' })
        .expect(403);
      await http().get(`/api/assets/${id}/assignments`).set(as(role)).expect(403);
    }
    await http()
      .get('/api/asset-assignments/00000000-0000-4000-8000-000000000000')
      .set(as(Role.EMPLOYEE))
      .expect(403);
    expect((await prisma.asset.findUniqueOrThrow({ where: { id } })).status).toBe('IN_STOCK');
  });

  it('GET /employees/:id/assets theo phạm vi: EMPLOYEE chỉ của mình', async () => {
    const id = await newAsset();
    await http().post(`/api/assets/${id}/assign`).set(admin).send({ employeeId: empB }).expect(201);
    await http().get(`/api/employees/${empA}/assets`).set(as(Role.EMPLOYEE)).expect(200);
    await http().get(`/api/employees/${empB}/assets`).set(as(Role.EMPLOYEE)).expect(404);
    await http().get(`/api/employees/${empB}/assets`).set(as(Role.MANAGER)).expect(200);
  });

  it('đổi trạng thái thủ công khỏi IN_USE đóng bản ghi cấp phát', async () => {
    const id = await newAsset();
    await http().post(`/api/assets/${id}/assign`).set(admin).send({ employeeId: empA }).expect(201);
    await http().patch(`/api/assets/${id}`).set(admin).send({ status: 'BROKEN' }).expect(200);
    expect(await prisma.assetAssignment.count({ where: { assetId: id, returnedAt: null } })).toBe(
      0,
    );
  });

  it('GET /assets/config trả publicWebUrl', async () => {
    const r = await http().get('/api/assets/config').set(as(Role.EMPLOYEE)).expect(200);
    expect(r.body).toHaveProperty('publicWebUrl');
  });
});
