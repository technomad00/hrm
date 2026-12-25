import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';

export async function seedAdmin(prisma: PrismaClient) {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error('Thiếu SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD');
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing; // idempotent: không ghi đè mật khẩu đã đổi
  return prisma.user.create({
    data: { email, passwordHash: await bcrypt.hash(password, 10), role: Role.ADMIN_HR },
  });
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const u = await seedAdmin(prisma);
    console.log(`Seed OK: ${u.email}`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
