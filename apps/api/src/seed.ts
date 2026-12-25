import { AssetStatus, PrismaClient, Role } from '@prisma/client';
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

const ASSET_CATEGORIES = [
  { name: 'Laptop', description: 'Máy tính xách tay' },
  { name: 'Màn hình', description: null },
  { name: 'Điện thoại', description: 'Điện thoại / máy tính bảng' },
  { name: 'Thiết bị mạng', description: 'Router, switch, access point' },
  { name: 'Nội thất', description: 'Bàn, ghế, tủ' },
];

const DAY_MS = 86_400_000;
// [tên, loại, hãng, model, serial, giá (VND), ngày mua (cách hôm nay), BH còn (ngày, null = không BH), trạng thái, mã NV giữ]
type SeedAsset = [
  string,
  string,
  string,
  string,
  string,
  number,
  number,
  number | null,
  AssetStatus,
  string?,
];
const ASSETS: SeedAsset[] = [
  [
    'MacBook Pro 14"',
    'Laptop',
    'Apple',
    'MBP14 M3',
    'C02XK1A001',
    49_900_000,
    -200,
    165,
    'IN_USE',
    'NV001',
  ],
  [
    'Dell Latitude 5440',
    'Laptop',
    'Dell',
    'Latitude 5440',
    'DL5440-0002',
    23_500_000,
    -340,
    25,
    'IN_USE',
    'NV003',
  ],
  [
    'Dell Latitude 5440',
    'Laptop',
    'Dell',
    'Latitude 5440',
    'DL5440-0003',
    23_500_000,
    -340,
    25,
    'IN_USE',
    'NV004',
  ],
  [
    'ThinkPad T14',
    'Laptop',
    'Lenovo',
    'T14 Gen 4',
    'LNV-T14-0004',
    27_000_000,
    -100,
    265,
    'IN_STOCK',
  ],
  [
    'ThinkPad E14',
    'Laptop',
    'Lenovo',
    'E14 Gen 5',
    'LNV-E14-0005',
    19_800_000,
    -700,
    -10,
    'REPAIRING',
  ],
  [
    'Dell UltraSharp 24"',
    'Màn hình',
    'Dell',
    'U2423H',
    'DU2423-0006',
    6_200_000,
    -350,
    10,
    'IN_USE',
    'NV003',
  ],
  [
    'Dell UltraSharp 27"',
    'Màn hình',
    'Dell',
    'U2723QE',
    'DU2723-0007',
    12_900_000,
    -320,
    40,
    'IN_STOCK',
  ],
  ['LG 24" Full HD', 'Màn hình', 'LG', '24MR400', 'LG24-0008', 3_100_000, -900, -170, 'BROKEN'],
  [
    'iPhone 14',
    'Điện thoại',
    'Apple',
    'iPhone 14 128GB',
    'IPH14-0009',
    18_500_000,
    -500,
    0,
    'IN_USE',
    'NV002',
  ],
  [
    'Samsung Galaxy Tab S9',
    'Điện thoại',
    'Samsung',
    'SM-X710',
    'SGT-S9-0010',
    16_000_000,
    -60,
    305,
    'IN_STOCK',
  ],
  [
    'Router Cisco RV340',
    'Thiết bị mạng',
    'Cisco',
    'RV340',
    'CSC-RV340-0011',
    7_800_000,
    -1000,
    null,
    'IN_STOCK',
  ],
  [
    'Switch TP-Link 24 cổng',
    'Thiết bị mạng',
    'TP-Link',
    'TL-SG1024D',
    'TPL-SG24-0012',
    1_900_000,
    -800,
    null,
    'IN_STOCK',
  ],
  [
    'Ghế công thái học',
    'Nội thất',
    'Hòa Phát',
    'GL-01',
    'HP-GL01-0013',
    2_400_000,
    -400,
    null,
    'IN_USE',
    'NV004',
  ],
  [
    'Bàn làm việc 1m4',
    'Nội thất',
    'Hòa Phát',
    'HP-140',
    'HP-140-0014',
    2_100_000,
    -400,
    null,
    'IN_STOCK',
  ],
  [
    'Laptop cũ HP ProBook',
    'Laptop',
    'HP',
    'ProBook 450 G7',
    'HP-PB450-0015',
    15_000_000,
    -1500,
    -800,
    'DISPOSED',
  ],
  [
    'Điện thoại Nokia dự phòng',
    'Điện thoại',
    'Nokia',
    '150',
    'NK150-0016',
    700_000,
    -1200,
    -900,
    'LOST',
  ],
];

// Chỉ seed khi chưa có tài sản nào (entrypoint chạy seed ở mọi lần start; không tái tạo thứ admin đã xóa).
export async function seedAssets(prisma: PrismaClient, now = new Date()) {
  if ((await prisma.asset.count()) + (await prisma.assetCategory.count()) > 0) return;
  const cats = new Map<string, string>();
  for (const c of ASSET_CATEGORIES) {
    const row = await prisma.assetCategory.create({ data: c });
    cats.set(c.name, row.id);
  }
  const today = new Date(
    `${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now)}T00:00:00.000Z`,
  );
  const day = (n: number) => new Date(today.getTime() + n * DAY_MS);
  let i = 0;
  for (const [
    name,
    cat,
    brand,
    model,
    serial,
    price,
    bought,
    warranty,
    status,
    holderCode,
  ] of ASSETS) {
    i++;
    const holder = holderCode
      ? await prisma.employee.findUnique({ where: { employeeCode: holderCode } })
      : null;
    await prisma.asset.create({
      data: {
        code: `TS-${String(i).padStart(4, '0')}`,
        name,
        categoryId: cats.get(cat)!,
        brand,
        model,
        serial,
        purchasePrice: price,
        purchaseDate: day(bought),
        warrantyUntil: warranty === null ? null : day(warranty),
        supplier: 'Công ty TNHH Thiết bị Số',
        status,
        currentHolderId: status === 'IN_USE' ? (holder?.id ?? null) : null,
      },
    });
  }
  // Đồng bộ sequence để tài sản mới tiếp tục từ TS-0017.
  await prisma.$executeRaw`SELECT setval('asset_code_seq', ${i})`;
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const u = await seedAdmin(prisma);
    await seedOrg(prisma);
    await seedAssets(prisma);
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
