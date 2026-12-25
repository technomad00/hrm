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
    const created = await prisma.asset.create({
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
    if (status === 'IN_USE' && holder) {
      await prisma.assetAssignment.create({
        data: {
          assetId: created.id,
          employeeId: holder.id,
          assignedAt: day(Math.min(bought + 7, -1)),
          conditionOnAssign: 'Máy mới, đầy đủ phụ kiện',
        },
      });
    }
  }
  // Đồng bộ sequence để tài sản mới tiếp tục từ TS-0017.
  await prisma.$executeRaw`SELECT setval('asset_code_seq', ${i})`;
}

type Seed = {
  code: string;
  name: string;
  dept: string;
  pos: string;
  manager?: string;
  gender: 'NAM' | 'NU';
  dob: string;
  start: string;
  type?: 'CHINH_THUC' | 'THU_VIEC' | 'CTV' | 'THUC_TAP';
};
const PROFILE_EMPLOYEES: Seed[] = [
  {
    code: 'NV001',
    name: 'Nguyễn Văn An',
    dept: 'Ban giám đốc',
    pos: 'Giám đốc',
    gender: 'NAM',
    dob: '1980-03-12',
    start: '2018-01-02',
  },
  {
    code: 'NV002',
    name: 'Trần Thị Bình',
    dept: 'Nhân sự',
    pos: 'Trưởng phòng',
    manager: 'NV001',
    gender: 'NU',
    dob: '1987-07-21',
    start: '2019-04-15',
  },
  {
    code: 'NV003',
    name: 'Lê Hoàng Cường',
    dept: 'Kỹ thuật',
    pos: 'Trưởng phòng',
    manager: 'NV001',
    gender: 'NAM',
    dob: '1985-11-02',
    start: '2019-06-01',
  },
  {
    code: 'NV004',
    name: 'Phạm Minh Dũng',
    dept: 'Kỹ thuật',
    pos: 'Nhân viên',
    manager: 'NV003',
    gender: 'NAM',
    dob: '1992-05-30',
    start: '2021-02-01',
  },
  {
    code: 'NV005',
    name: 'Hoàng Thu Hà',
    dept: 'Kỹ thuật',
    pos: 'Nhân viên',
    manager: 'NV003',
    gender: 'NU',
    dob: '1994-09-09',
    start: '2022-03-14',
  },
  {
    code: 'NV006',
    name: 'Đỗ Quang Huy',
    dept: 'Kỹ thuật',
    pos: 'Thực tập sinh',
    manager: 'NV004',
    gender: 'NAM',
    dob: '2002-01-18',
    start: '2026-09-01',
    type: 'THUC_TAP',
  },
  {
    code: 'NV007',
    name: 'Vũ Ngọc Lan',
    dept: 'Nhân sự',
    pos: 'Nhân viên',
    manager: 'NV002',
    gender: 'NU',
    dob: '1995-12-25',
    start: '2023-05-08',
    type: 'THU_VIEC',
  },
  {
    code: 'NV008',
    name: 'Bùi Anh Khoa',
    dept: 'Kinh doanh',
    pos: 'Trưởng phòng',
    manager: 'NV001',
    gender: 'NAM',
    dob: '1988-04-04',
    start: '2020-08-17',
  },
  {
    code: 'NV009',
    name: 'Ngô Thanh Mai',
    dept: 'Kinh doanh',
    pos: 'Nhân viên',
    manager: 'NV008',
    gender: 'NU',
    dob: '1996-06-16',
    start: '2022-10-10',
  },
  {
    code: 'NV010',
    name: 'Đặng Văn Nam',
    dept: 'Kinh doanh',
    pos: 'Nhân viên',
    manager: 'NV008',
    gender: 'NAM',
    dob: '1990-08-08',
    start: '2024-01-15',
    type: 'CTV',
  },
];

// Hồ sơ đầy đủ (~10 nhân viên, có quan hệ quản lý). Chỉ chạy khi mới có dữ liệu T2 (<= 4 nhân viên,
// chưa có NV005) để không hồi sinh dữ liệu admin đã xóa/sửa.
export async function seedEmployeeProfiles(prisma: PrismaClient) {
  const count = await prisma.employee.count();
  if (count > 4 || (await prisma.employee.findUnique({ where: { employeeCode: 'NV005' } }))) return;
  const ids = new Map<string, string>();
  for (const e of PROFILE_EMPLOYEES) {
    const [dept, pos] = await Promise.all([
      prisma.department.findUnique({ where: { name: e.dept } }),
      prisma.position.findUnique({ where: { name: e.pos } }),
    ]);
    const data = {
      fullName: e.name,
      gender: e.gender,
      dateOfBirth: new Date(`${e.dob}T00:00:00.000Z`),
      startDate: new Date(`${e.start}T00:00:00.000Z`),
      employmentType: e.type ?? 'CHINH_THUC',
      phone: `09${e.code.slice(2).padStart(8, '0')}`,
      email: `${e.code.toLowerCase()}@congty.vn`,
      departmentId: dept?.id,
      positionId: pos?.id,
    } as const;
    const row = await prisma.employee.upsert({
      where: { employeeCode: e.code },
      update: data,
      create: { employeeCode: e.code, ...data },
    });
    ids.set(e.code, row.id);
  }
  for (const e of PROFILE_EMPLOYEES) {
    if (e.manager) {
      await prisma.employee.updateMany({
        where: { employeeCode: e.code, managerId: null },
        data: { managerId: ids.get(e.manager) },
      });
    }
  }
  // Trưởng phòng Kinh doanh (chỉ khi chưa có).
  await prisma.department.updateMany({
    where: { name: 'Kinh doanh', headId: null },
    data: { headId: ids.get('NV008') },
  });
}

// Tài khoản demo: MANAGER (NV003 – trưởng phòng Kỹ thuật, quản lý NV004/NV005) và EMPLOYEE (NV005).
// Chỉ tạo khi đặt SEED_MANAGER_PASSWORD / SEED_EMPLOYEE_PASSWORD; idempotent, không ghi đè.
const DEMO_USERS: { code: string; role: Role; envKey: string }[] = [
  { code: 'NV003', role: Role.MANAGER, envKey: 'SEED_MANAGER_PASSWORD' },
  { code: 'NV005', role: Role.EMPLOYEE, envKey: 'SEED_EMPLOYEE_PASSWORD' },
];

export async function seedDemoUsers(prisma: PrismaClient) {
  for (const d of DEMO_USERS) {
    const password = process.env[d.envKey];
    if (!password) continue;
    const emp = await prisma.employee.findUnique({
      where: { employeeCode: d.code },
      include: { user: true },
    });
    const email = emp?.email?.trim().toLowerCase();
    if (!emp || !email || emp.user || emp.status !== 'DANG_LAM') continue;
    if (await prisma.user.findUnique({ where: { email } })) continue;
    await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        role: d.role,
        employeeId: emp.id,
      },
    });
  }
}

const LEAVE_TYPES = [
  { name: 'Phép năm', deductsBalance: true },
  { name: 'Nghỉ ốm', deductsBalance: false },
  { name: 'Việc riêng', deductsBalance: false },
  { name: 'Không lương', deductsBalance: false },
];

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
// Ngày theo múi giờ Asia/Ho_Chi_Minh.
const vnDay = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);

// Đơn đã xử lý mẫu: 1 đơn APPROVED phủ hôm nay (NV004 nghỉ nửa ngày sáng, loại Việc riêng → "ai nghỉ hôm nay"),
// 1 đơn APPROVED phép năm trong quá khứ (NV005, trừ quỹ), 1 đơn REJECTED (NV005).
async function seedLeaveDecided(
  prisma: PrismaClient,
  today: Date,
  year: number,
  emps: { id: string; employeeCode: string }[],
) {
  const id = (c: string) => emps.find((e) => e.employeeCode === c)?.id;
  const ids = { nv003: id('NV003'), nv004: id('NV004'), nv005: id('NV005') };
  if (!ids.nv004 || !ids.nv005) return;
  const personal = await prisma.leaveType.findUniqueOrThrow({ where: { name: 'Việc riêng' } });
  const annual = await prisma.leaveType.findUniqueOrThrow({ where: { name: 'Phép năm' } });
  const decided = { approverId: ids.nv003 ?? null, decidedAt: new Date() };
  // Hôm nay nếu là Thứ 7/CN thì lùi về Thứ 6 gần nhất để đơn vẫn có ngày làm việc.
  const dow = today.getUTCDay();
  const day = dow === 0 ? addDays(today, -2) : dow === 6 ? addDays(today, -1) : today;
  if (day.getUTCFullYear() === year) {
    await prisma.leaveRequest.create({
      data: {
        employeeId: ids.nv004,
        typeId: personal.id,
        fromDate: day,
        toDate: day,
        halfDay: 'MORNING',
        days: 0.5,
        reason: 'Đi khám sức khỏe',
        status: 'APPROVED',
        ...decided,
      },
    });
  }
  // Ngày bắt đầu xác định: lùi 21 ngày rồi dời về Thứ 2–Thứ 5 gần nhất (Thứ 6 -1, Thứ 7 -2, CN -3);
  // nếu rơi sang năm trước (đầu tháng 1) thì dùng Thứ 2 của 2 tuần sau hôm nay (vẫn trong năm hiện tại).
  const past = addDays(today, -21);
  const pastDow = past.getUTCDay();
  let start = addDays(past, pastDow === 5 ? -1 : pastDow === 6 ? -2 : pastDow === 0 ? -3 : 0);
  let rej = addDays(start, -14);
  if (start.getUTCFullYear() !== year || rej.getUTCFullYear() !== year) {
    start = addDays(addDays(today, (8 - today.getUTCDay()) % 7 || 7), 14);
    rej = addDays(start, 7);
  }
  await prisma.leaveRequest.create({
    data: {
      employeeId: ids.nv005,
      typeId: annual.id,
      fromDate: start,
      toDate: addDays(start, 1),
      days: 2,
      reason: 'Du lịch gia đình',
      status: 'APPROVED',
      ...decided,
    },
  });
  await prisma.leaveRequest.create({
    data: {
      employeeId: ids.nv005,
      typeId: annual.id,
      fromDate: rej,
      toDate: rej,
      days: 1,
      reason: 'Việc cá nhân',
      status: 'REJECTED',
      approverNote: 'Trùng đợt bàn giao dự án',
      ...decided,
    },
  });
}

// Chỉ seed khi chưa có loại nghỉ nào (không hồi sinh loại nghỉ/đơn mà HR đã xóa). Quỹ phép 12 ngày
// cho nhân viên đang làm trong năm hiện tại + vài đơn PENDING mẫu cho NV004/NV005.
export async function seedLeave(prisma: PrismaClient, now = new Date()) {
  if ((await prisma.leaveType.count()) > 0) return;
  await prisma.leaveType.createMany({ data: LEAVE_TYPES, skipDuplicates: true });
  const year = Number(vnDay(now).slice(0, 4));
  const emps = await prisma.employee.findMany({
    where: { status: 'DANG_LAM' },
    select: { id: true, employeeCode: true },
  });
  await prisma.leaveBalance.createMany({
    data: emps.map((e) => ({ employeeId: e.id, year, totalDays: 12 })),
    skipDuplicates: true,
  });
  const base = new Date(`${vnDay(now)}T00:00:00.000Z`);
  await seedLeaveDecided(prisma, base, year, emps);
  // Thứ 2 của tuần kế tiếp.
  // Lùi từng tuần cho tới khi đơn NV005 (Thứ 3–Thứ 4) nằm trọn trong năm hiện tại → luôn có ≥1 đơn PENDING.
  let monday = addDays(base, (8 - base.getUTCDay()) % 7 || 7);
  while (addDays(monday, 2).getUTCFullYear() !== year) monday = addDays(monday, -7);
  const annual = await prisma.leaveType.findUniqueOrThrow({ where: { name: 'Phép năm' } });
  const personal = await prisma.leaveType.findUniqueOrThrow({ where: { name: 'Việc riêng' } });
  const samples = [
    {
      code: 'NV005',
      typeId: annual.id,
      from: addDays(monday, 1),
      to: addDays(monday, 2),
      days: 2,
      halfDay: 'NONE' as const,
      reason: 'Về quê',
    },
    {
      code: 'NV004',
      typeId: personal.id,
      from: addDays(monday, 7),
      to: addDays(monday, 7),
      days: 0.5,
      halfDay: 'MORNING' as const,
      reason: 'Việc gia đình',
    },
  ];
  for (const s of samples) {
    const emp = emps.find((e) => e.employeeCode === s.code);
    if (!emp || s.to.getUTCFullYear() !== year) continue;
    await prisma.leaveRequest.create({
      data: {
        employeeId: emp.id,
        typeId: s.typeId,
        fromDate: s.from,
        toDate: s.to,
        halfDay: s.halfDay,
        days: s.days,
        reason: s.reason,
      },
    });
  }
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const u = await seedAdmin(prisma);
    await seedOrg(prisma);
    await seedEmployeeProfiles(prisma);
    await seedAssets(prisma);
    await seedDemoUsers(prisma);
    await seedLeave(prisma);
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
