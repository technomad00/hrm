import type { PrismaClient } from '@prisma/client';

/**
 * Dọn toàn bộ dữ liệu DB test, không phụ thuộc thứ tự khóa ngoại:
 * TRUNCATE mọi bảng nghiệp vụ trong schema public (trừ _prisma_migrations)
 * bằng một câu lệnh CASCADE, và đặt lại sequence mã tài sản.
 * Tự động bao gồm bảng mới thêm sau này.
 */
export async function resetDb(prisma: PrismaClient): Promise<void> {
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  if (rows.length > 0) {
    const list = rows.map((r) => `"${r.tablename.replace(/"/g, '""')}"`).join(', ');
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  }
  await prisma.$executeRawUnsafe(`ALTER SEQUENCE IF EXISTS "asset_code_seq" RESTART WITH 1`);
}
