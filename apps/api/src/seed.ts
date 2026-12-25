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

const DEPARTMENTS = [
  { name: 'Ban giám đốc', description: 'Điều hành công ty' },
  { name: 'Nhân sự', description: 'Tuyển dụng, lương thưởng, hành chính' },
  { name: 'Kỹ thuật', description: 'Phát triển sản phẩm' },
  { name: 'Kinh doanh', description: 'Bán hàng và chăm sóc khách hàng' },
];
const POSITIONS = [
  { name: 'Giám đốc', description: null },
  { name: 'Trưởng phòng', description: null },
  { name: 'Nhân viên', description: null },
  { name: 'Thực tập sinh', description: null },
];
const EMPLOYEES = [
  { employeeCode: 'NV001', fullName: 'Nguyễn Văn An', dept: 'Ban giám đốc', pos: 'Giám đốc' },
  { employeeCode: 'NV002', fullName: 'Trần Thị Bình', dept: 'Nhân sự', pos: 'Trưởng phòng' },
  { employeeCode: 'NV003', fullName: 'Lê Hoàng Cường', dept: 'Kỹ thuật', pos: 'Trưởng phòng' },
  { employeeCode: 'NV004', fullName: 'Phạm Minh Dũng', dept: 'Kỹ thuật', pos: 'Nhân viên' },
];

// Chỉ seed khi chưa có dữ liệu tổ chức. Entrypoint chạy seed ở mọi lần start nên không được
// tạo lại phòng ban/chức danh/nhân viên mà admin đã xóa, đổi tên hoặc bỏ trưởng phòng.
export async function seedOrg(prisma: PrismaClient) {
  const [d, p, e] = await Promise.all([
    prisma.department.count(),
    prisma.position.count(),
    prisma.employee.count(),
  ]);
  if (d + p + e > 0) return;
  for (const d of DEPARTMENTS) {
    await prisma.department.upsert({ where: { name: d.name }, update: {}, create: d });
  }
  for (const p of POSITIONS) {
    await prisma.position.upsert({ where: { name: p.name }, update: {}, create: p });
  }
  for (const e of EMPLOYEES) {
    const [dept, pos] = await Promise.all([
      prisma.department.findUnique({ where: { name: e.dept } }),
      prisma.position.findUnique({ where: { name: e.pos } }),
    ]);
    await prisma.employee.upsert({
      where: { employeeCode: e.employeeCode },
      update: {},
      create: {
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        departmentId: dept?.id,
        positionId: pos?.id,
      },
    });
  }
  // Trưởng phòng mặc định (chỉ khi chưa có).
  for (const [dept, code] of [
    ['Ban giám đốc', 'NV001'],
    ['Nhân sự', 'NV002'],
    ['Kỹ thuật', 'NV003'],
  ]) {
    const emp = await prisma.employee.findUnique({ where: { employeeCode: code } });
    if (emp) {
      await prisma.department.updateMany({
        where: { name: dept, headId: null },
        data: { headId: emp.id },
      });
    }
  }
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const u = await seedAdmin(prisma);
    await seedOrg(prisma);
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
