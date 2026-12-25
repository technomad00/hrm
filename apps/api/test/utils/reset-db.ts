import type { PrismaClient } from '@prisma/client';

/**
 * Dọn toàn bộ dữ liệu DB test, không phụ thuộc thứ tự khóa ngoại:
 * TRUNCATE mọi bảng nghiệp vụ trong schema hiện tại (current_schema(), trừ _prisma_migrations)
 * bằng một câu lệnh CASCADE. Tự động bao gồm bảng mới thêm sau này.
 *
 * AN TOÀN: từ chối chạy nếu tên database không chứa "test", để không xóa nhầm DB dev/thật.
 */
export async function resetDb(prisma: PrismaClient): Promise<void> {
  const [{ db }] = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
  if (!db.toLowerCase().includes('test')) {
    throw new Error(
      `resetDb bị chặn: database "${db}" không phải DB test (tên phải chứa "test"). ` +
        `Hãy trỏ DATABASE_URL tới DB test (vd. hrm_test) rồi chạy lại. Không có dữ liệu nào bị xóa.`,
    );
  }
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  if (rows.length > 0) {
    const list = rows.map((r) => `"${r.tablename.replace(/"/g, '""')}"`).join(', ');
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  }
  // asset_code_seq là SEQUENCE độc lập (dùng cho mã tài sản), không thuộc cột identity của bảng nào
  // nên RESTART IDENTITY ở trên không đặt lại nó; phải reset riêng để mã tài sản bắt đầu từ 1.
  await prisma.$executeRawUnsafe(`ALTER SEQUENCE IF EXISTS "asset_code_seq" RESTART WITH 1`);
}
