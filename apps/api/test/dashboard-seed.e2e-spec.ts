import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { seedAdmin, seedAssets, seedEmployeeProfiles, seedLeave, seedOrg } from '../src/seed';
import { createApp, resetDb } from './helpers';

// Số liệu dashboard phải khớp dữ liệu seed thật. Nếu seed đổi, cập nhật các con số dưới đây.
describe('Dashboard khớp dữ liệu seed (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  let body: {
    employees: { active: number; byDepartment: { name: string; count: number }[] };
    assets: { total: number; totalValue: number };
    leave: { pendingRequests: number };
  };

  beforeAll(async () => {
    await resetDb(prisma);
    process.env.SEED_ADMIN_EMAIL = 'seed-admin@dash.test';
    process.env.SEED_ADMIN_PASSWORD = 'Seed@12345';
    await prisma.assetAssignment.deleteMany();
    await prisma.leaveRequest.deleteMany();
    await prisma.leaveBalance.deleteMany();
    await prisma.leaveType.deleteMany();
    await prisma.user.deleteMany();
    await prisma.asset.deleteMany();
    await prisma.assetCategory.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.department.deleteMany();
    await prisma.position.deleteMany();
    await prisma.$executeRaw`SELECT setval('asset_code_seq', 1, false)`;
    const now = new Date();
    await seedAdmin(prisma);
    await seedOrg(prisma);
    await seedEmployeeProfiles(prisma);
    await seedAssets(prisma, now);
    await seedLeave(prisma, now);
    app = await createApp();
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'seed-admin@dash.test', password: 'Seed@12345' })
      .expect(200);
    const res = await request(app.getHttpServer())
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    body = res.body;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('nhân sự: 10 người đang làm, phân bổ theo phòng ban', () => {
    expect(body.employees.active).toBe(10);
    const byDept = Object.fromEntries(body.employees.byDepartment.map((x) => [x.name, x.count]));
    expect(byDept).toEqual({
      'Ban giám đốc': 1,
      'Kinh doanh': 3,
      'Kỹ thuật': 4,
      'Nhân sự': 2,
    });
  });

  it('tài sản: 16 cái, tổng giá trị 214.600.000', () => {
    expect(body.assets.total).toBe(16);
    expect(body.assets.totalValue).toBe(214_600_000);
  });

  it('nghỉ phép: 1 đơn chờ duyệt', () => {
    expect(body.leave.pendingRequests).toBe(1);
  });
});
