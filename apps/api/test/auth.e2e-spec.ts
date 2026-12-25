import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/setup';
import { seedAdmin } from '../src/seed';
import { resetDb } from './helpers';

describe('Auth (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const email = 'admin-e2e@example.com';
  const password = 'Admin@12345';

  beforeAll(async () => {
    await resetDb(prisma);
    await prisma.user.deleteMany();
    await prisma.user.create({
      data: { email, passwordHash: await bcrypt.hash(password, 4), role: Role.ADMIN_HR },
    });
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('đăng nhập đúng trả về token + user', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ email, role: 'ADMIN_HR' });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('đăng nhập sai mật khẩu → 401 tiếng Việt', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: 'sai-mat-khau' })
      .expect(401);
    expect(res.body.message).toBe('Email hoặc mật khẩu không đúng');
  });

  it('email không tồn tại → 401', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password })
      .expect(401);
  });

  it('GET /api/auth/me không token → 401', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
  });

  it('GET /api/auth/me có token → thông tin user', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password });
    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(res.body).toMatchObject({ email, role: 'ADMIN_HR', isActive: true });
  });

  it('user bị khóa (isActive=false): token cũ bị từ chối, không đăng nhập được', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password });
    await prisma.user.update({ where: { email }, data: { isActive: false } });
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(401);
    await prisma.user.update({ where: { email }, data: { isActive: true } });
  });

  it('seed admin idempotent', async () => {
    const prev = { e: process.env.SEED_ADMIN_EMAIL, p: process.env.SEED_ADMIN_PASSWORD };
    process.env.SEED_ADMIN_EMAIL = 'seed@example.com';
    process.env.SEED_ADMIN_PASSWORD = 'Seed@12345';
    try {
      await seedAdmin(prisma);
      await seedAdmin(prisma);
    } finally {
      if (prev.e === undefined) delete process.env.SEED_ADMIN_EMAIL;
      else process.env.SEED_ADMIN_EMAIL = prev.e;
      if (prev.p === undefined) delete process.env.SEED_ADMIN_PASSWORD;
      else process.env.SEED_ADMIN_PASSWORD = prev.p;
    }
    expect(await prisma.user.count({ where: { email: 'seed@example.com' } })).toBe(1);
  });

  it('/api/health công khai', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200);
  });
});
