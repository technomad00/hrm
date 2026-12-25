import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { seedAssets } from '../src/seed';
import { configureApp } from '../src/setup';
import { todayVN } from '../src/assets/assets.service';
import { resetDb } from './helpers';

const DAY = 86_400_000;
const ymd = (offsetDays: number) =>
  new Date(todayVN().getTime() + offsetDays * DAY).toISOString().slice(0, 10);

describe('Tài sản (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const tokens: Record<Role, string> = { ADMIN_HR: '', MANAGER: '', EMPLOYEE: '' };
  const http = () => request(app.getHttpServer());
  const auth = (r: Role) => ({ Authorization: `Bearer ${tokens[r]}` });
  const admin: Record<string, string> = { Authorization: '' };
  let laptopCat = '';
  let monitorCat = '';
  let emp = '';

  beforeAll(async () => {
    await resetDb(prisma);
    await prisma.assetAssignment.deleteMany();
    await prisma.asset.deleteMany();
    await prisma.assetCategory.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.department.deleteMany();
    await prisma.position.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$executeRaw`SELECT setval('asset_code_seq', 1, false)`;
    const hash = await bcrypt.hash('Pass@12345', 4);
    for (const role of Object.values(Role)) {
      await prisma.user.create({
        data: { email: `${role.toLowerCase()}@asset.test`, passwordHash: hash, role },
      });
    }
    emp = (await prisma.employee.create({ data: { employeeCode: 'A001', fullName: 'Người Giữ' } }))
      .id;
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    for (const role of Object.values(Role)) {
      const res = await http()
        .post('/api/auth/login')
        .send({ email: `${role.toLowerCase()}@asset.test`, password: 'Pass@12345' })
        .expect(200);
      tokens[role] = res.body.accessToken;
    }
    admin.Authorization = `Bearer ${tokens.ADMIN_HR}`;
    laptopCat = (
      await http().post('/api/asset-categories').set(admin).send({ name: 'Laptop' }).expect(201)
    ).body.id;
    monitorCat = (
      await http().post('/api/asset-categories').set(admin).send({ name: 'Màn hình' }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('chưa đăng nhập → 401', async () => {
    await http().get('/api/assets').expect(401);
  });

  it.each([Role.EMPLOYEE, Role.MANAGER])('%s đọc được, nhưng gọi API ghi → 403', async (r) => {
    const h = auth(r);
    await http().get('/api/assets').set(h).expect(200);
    await http().get('/api/asset-categories').set(h).expect(200);
    const a = await prisma.asset.create({
      data: { code: `X-${r}`, name: 'X', categoryId: laptopCat },
    });
    const res = await http()
      .post('/api/assets')
      .set(h)
      .send({ name: 'Y', categoryId: laptopCat })
      .expect(403);
    expect(res.body.message).toBe('Bạn không có quyền thực hiện thao tác này');
    await http().patch(`/api/assets/${a.id}`).set(h).send({ name: 'Z' }).expect(403);
    await http().delete(`/api/assets/${a.id}`).set(h).expect(403);
    await http().post('/api/asset-categories').set(h).send({ name: 'Q' }).expect(403);
    await http().patch(`/api/asset-categories/${laptopCat}`).set(h).send({ name: 'Q' }).expect(403);
    await http().delete(`/api/asset-categories/${laptopCat}`).set(h).expect(403);
    await prisma.asset.delete({ where: { id: a.id } });
  });

  it('tạo tài sản → mã tự sinh TS-0001, TS-0002; sửa được; trùng mã → 400', async () => {
    const a = await http()
      .post('/api/assets')
      .set(admin)
      .send({ name: ' Dell 5440 ', categoryId: laptopCat, purchasePrice: 20000000 })
      .expect(201);
    expect(a.body.code).toBe('TS-0001');
    expect(a.body.name).toBe('Dell 5440');
    expect(a.body.status).toBe('IN_STOCK');
    expect(a.body.purchasePrice).toBe(20000000);
    const b = await http()
      .post('/api/assets')
      .set(admin)
      .send({ name: 'B', categoryId: laptopCat })
      .expect(201);
    expect(b.body.code).toBe('TS-0002');

    const edited = await http()
      .patch(`/api/assets/${a.body.id}`)
      .set(admin)
      .send({ code: 'LAP-100' })
      .expect(200);
    expect(edited.body.code).toBe('LAP-100');

    const dup = await http()
      .patch(`/api/assets/${b.body.id}`)
      .set(admin)
      .send({ code: 'LAP-100' })
      .expect(400);
    expect(dup.body.message).toBe('Mã tài sản đã tồn tại');
    await http()
      .post('/api/assets')
      .set(admin)
      .send({ code: 'LAP-100', name: 'C', categoryId: laptopCat })
      .expect(400);
  });

  it('mã tự sinh bỏ qua mã đã bị đặt tay trùng', async () => {
    await http()
      .post('/api/assets')
      .set(admin)
      .send({ code: 'TS-0003', name: 'Tay', categoryId: laptopCat })
      .expect(201);
    const r = await http()
      .post('/api/assets')
      .set(admin)
      .send({ name: 'Auto', categoryId: laptopCat })
      .expect(201);
    expect(r.body.code).toBe('TS-0004');
  });

  it('validate: thiếu tên/loại, loại không tồn tại, không đặt tay IN_USE, ngày sai', async () => {
    await http().post('/api/assets').set(admin).send({ categoryId: laptopCat }).expect(400);
    await http().post('/api/assets').set(admin).send({ name: 'x' }).expect(400);
    await http()
      .post('/api/assets')
      .set(admin)
      .send({ name: 'x', categoryId: '00000000-0000-4000-8000-000000000000' })
      .expect(400);
    await http()
      .post('/api/assets')
      .set(admin)
      .send({ name: 'x', categoryId: laptopCat, status: 'IN_USE' })
      .expect(400);
    await http()
      .post('/api/assets')
      .set(admin)
      .send({ name: 'x', categoryId: laptopCat, warrantyUntil: '2026-13-40' })
      .expect(400);
    await http()
      .post('/api/assets')
      .set(admin)
      .send({ name: 'x', categoryId: laptopCat, purchasePrice: -5 })
      .expect(400);
    const a = await prisma.asset.findFirstOrThrow({ where: { code: 'LAP-100' } });
    const res = await http()
      .patch(`/api/assets/${a.id}`)
      .set(admin)
      .send({ status: 'IN_USE' })
      .expect(400);
    expect(res.body.message).toContain('cấp phát');
    await http().patch(`/api/assets/${a.id}`).set(admin).send({ name: null }).expect(400);
    await http().patch(`/api/assets/${a.id}`).set(admin).send({ status: 'BROKEN' }).expect(200);
  });

  it('status: null → 400 (không phải 500) cho tạo và sửa', async () => {
    await http()
      .post('/api/assets')
      .set(admin)
      .send({ name: 'x', categoryId: laptopCat, status: null })
      .expect(400);
    const a = await prisma.asset.create({
      data: { code: 'NULLST', name: 'N', categoryId: laptopCat },
    });
    await http().patch(`/api/assets/${a.id}`).set(admin).send({ status: null }).expect(400);
    await http().patch(`/api/assets/${a.id}`).set(admin).send({ status: 'NOPE' }).expect(400);
    await prisma.asset.delete({ where: { id: a.id } });
  });

  it('sắp hết bảo hành: còn 10 ngày có, 40 ngày không, đã hết hạn không, hôm nay + 30 ngày có', async () => {
    await prisma.assetAssignment.deleteMany();
    await prisma.asset.deleteMany();
    const mk = (code: string, d: number | null) =>
      http()
        .post('/api/assets')
        .set(admin)
        .send({
          code,
          name: code,
          categoryId: laptopCat,
          warrantyUntil: d === null ? undefined : ymd(d),
        })
        .expect(201);
    const r10 = await mk('W10', 10);
    const r40 = await mk('W40', 40);
    const rPast = await mk('WPAST', -1);
    const r0 = await mk('W0', 0);
    const r30 = await mk('W30', 30);
    const r31 = await mk('W31', 31);
    await mk('WNONE', null);
    expect(r10.body.warrantyExpiringSoon).toBe(true);
    expect(r10.body.warrantyDaysLeft).toBe(10);
    expect(r40.body.warrantyExpiringSoon).toBe(false);
    expect(rPast.body.warrantyExpiringSoon).toBe(false);
    expect(r0.body.warrantyExpiringSoon).toBe(true);
    expect(r30.body.warrantyExpiringSoon).toBe(true);
    expect(r31.body.warrantyExpiringSoon).toBe(false);

    const list = await http().get('/api/assets?expiringSoon=true').set(admin).expect(200);
    expect(list.body.map((a: { code: string }) => a.code).sort()).toEqual(['W0', 'W10', 'W30']);
    const all = await http().get('/api/assets').set(admin).expect(200);
    expect(all.body).toHaveLength(7);
    expect(all.body.find((a: { code: string }) => a.code === 'W40').warrantyExpiringSoon).toBe(
      false,
    );
  });

  it('lọc theo loại/trạng thái/người giữ + tìm theo mã/serial/tên', async () => {
    await prisma.assetAssignment.deleteMany();
    await prisma.asset.deleteMany();
    await prisma.asset.createMany({
      data: [
        {
          code: 'TS-0101',
          name: 'MacBook Pro',
          serial: 'SN-ABC-1',
          categoryId: laptopCat,
          status: 'IN_USE',
          currentHolderId: emp,
        },
        {
          code: 'TS-0102',
          name: 'Dell Monitor',
          serial: 'SN-XYZ-2',
          categoryId: monitorCat,
          status: 'IN_STOCK',
        },
        {
          code: 'TS-0103',
          name: 'ThinkPad',
          serial: 'SN-ABC-3',
          categoryId: laptopCat,
          status: 'BROKEN',
        },
      ],
    });
    const codes = async (qs: string) =>
      (await http().get(`/api/assets?${qs}`).set(auth(Role.EMPLOYEE)).expect(200)).body.map(
        (a: { code: string }) => a.code,
      );
    expect(await codes(`categoryId=${laptopCat}`)).toEqual(['TS-0101', 'TS-0103']);
    expect(await codes('status=IN_STOCK')).toEqual(['TS-0102']);
    expect(await codes(`holderId=${emp}`)).toEqual(['TS-0101']);
    expect(await codes('q=sn-abc')).toEqual(['TS-0101', 'TS-0103']);
    expect(await codes('q=ts-0102')).toEqual(['TS-0102']);
    expect(await codes('q=thinkpad')).toEqual(['TS-0103']);
    expect(await codes(`categoryId=${laptopCat}&q=abc&status=BROKEN`)).toEqual(['TS-0103']);
    expect(await codes('q=khongco')).toEqual([]);
    await http().get('/api/assets?status=NOPE').set(admin).expect(400);
    const a = await prisma.asset.findFirstOrThrow({ where: { code: 'TS-0101' } });
    const one = await http().get(`/api/assets/${a.id}`).set(auth(Role.EMPLOYEE)).expect(200);
    expect(one.body.currentHolder.fullName).toBe('Người Giữ');
    expect(one.body.category.name).toBe('Laptop');
    await http().get('/api/assets/not-a-uuid').set(admin).expect(404);
    // Rời IN_USE → bỏ người giữ; giữ nguyên IN_USE khi sửa trường khác thì OK.
    await http()
      .patch(`/api/assets/${a.id}`)
      .set(admin)
      .send({ name: 'MBP', status: 'IN_USE' })
      .expect(200);
    const left = await http()
      .patch(`/api/assets/${a.id}`)
      .set(admin)
      .send({ status: 'REPAIRING' })
      .expect(200);
    expect(left.body.currentHolder).toBeNull();
  });

  it('loại tài sản: CRUD, trùng tên → 409, xóa loại còn tài sản → 400', async () => {
    const c = await http()
      .post('/api/asset-categories')
      .set(admin)
      .send({ name: ' Bàn ', description: 'Nội thất' })
      .expect(201);
    expect(c.body.name).toBe('Bàn');
    await http().post('/api/asset-categories').set(admin).send({ name: 'Bàn' }).expect(409);
    await http()
      .patch(`/api/asset-categories/${c.body.id}`)
      .set(admin)
      .send({ name: 'Bàn ghế' })
      .expect(200);
    const res = await http().delete(`/api/asset-categories/${laptopCat}`).set(admin).expect(400);
    expect(res.body.message).toContain('còn');
    await http().delete(`/api/asset-categories/${c.body.id}`).set(admin).expect(204);
    await http().delete(`/api/asset-categories/${c.body.id}`).set(admin).expect(404);
  });

  it('xóa tài sản; seed idempotent và sinh dữ liệu mẫu có tài sản sắp hết BH', async () => {
    const a = await prisma.asset.findFirstOrThrow();
    await http().delete(`/api/assets/${a.id}`).set(admin).expect(204);
    await http().get(`/api/assets/${a.id}`).set(admin).expect(404);

    await prisma.assetAssignment.deleteMany();
    await prisma.asset.deleteMany();
    await prisma.assetCategory.deleteMany();
    await prisma.employee.create({ data: { employeeCode: 'NV003', fullName: 'Lê Hoàng Cường' } });
    await seedAssets(prisma);
    await seedAssets(prisma);
    expect(await prisma.asset.count()).toBe(16);
    const soon = await http().get('/api/assets?expiringSoon=true').set(admin).expect(200);
    expect(soon.body.length).toBeGreaterThanOrEqual(3);
    const created = await http()
      .post('/api/assets')
      .set(admin)
      .send({ name: 'Mới', categoryId: (await prisma.assetCategory.findFirstOrThrow()).id })
      .expect(201);
    expect(created.body.code).toBe('TS-0017');
  });
});
