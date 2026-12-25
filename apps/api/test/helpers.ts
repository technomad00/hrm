import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/setup';

export const PW = 'Pass@12345';

export async function createApp(): Promise<INestApplication> {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

export async function mkUser(
  prisma: PrismaClient,
  email: string,
  role: Role,
  employeeId?: string,
  isActive = true,
) {
  return prisma.user.create({
    data: { email, passwordHash: await bcrypt.hash(PW, 4), role, employeeId, isActive },
  });
}

export async function login(app: INestApplication, email: string, password = PW) {
  const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password });
  return res;
}
