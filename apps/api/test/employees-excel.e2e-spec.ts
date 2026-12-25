import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as ExcelJS from 'exceljs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/setup';
import { resetDb } from './helpers';

const HEAD = [
  'Mã NV',
  'Họ tên',
  'Ngày sinh',
  'Giới tính',
  'CCCD',
  'Số điện thoại',
  'Email',
  'Địa chỉ',
  'Phòng ban',
  'Chức danh',
  'Quản lý trực tiếp (mã NV hoặc họ tên)',
  'Ngày vào làm',
  'Loại hình',
  'Trạng thái',
  'Ngày nghỉ việc',
  'Tài khoản ngân hàng',
  'Ghi chú',
];

async function xlsx(rows: (string | undefined)[][], header: string[] = HEAD): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Nhân viên');
  ws.addRow(header);
  rows.forEach((r) => ws.addRow(header.map((_, i) => r[i] ?? '')));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const R = (code: string, name: string, extra: Record<number, string> = {}) => {
  const r: string[] = Array(17).fill('');
  r[0] = code;
  r[1] = name;
  for (const [i, v] of Object.entries(extra)) r[Number(i)] = v;
  return r;
};

describe('Nhập/Xuất Excel nhân viên (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const http = () => request(app.getHttpServer());
  const tokens: Record<string, string> = {};
  const auth = (k: string) => ({ Authorization: `Bearer ${tokens[k]}` });
  const upload = (k: string, buf: Buffer) =>
    http().post('/api/employees/import').set(auth(k)).attach('file', buf, 'nv.xlsx');
  const binary = (res: request.Response, cb: (b: Buffer) => void) => {
    const chunks: Buffer[] = [];
    res.on('data', (c: Buffer) => chunks.push(c));
    res.on('end', () => cb(Buffer.concat(chunks)));
  };
  const download = async (path: string, k = 'admin') => {
    const res = await http()
      .get(path)
      .set(auth(k))
      .buffer(true)
      .parse((r, cb) => binary(r as unknown as request.Response, (b) => cb(null, b)));
    return res;
  };

  beforeAll(async () => {
    await resetDb(prisma);
    await prisma.user.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.department.deleteMany();
    await prisma.position.deleteMany();
    await prisma.department.create({ data: { name: 'Phòng Kinh doanh' } });
    await prisma.position.create({ data: { name: 'Nhân viên' } });
    await prisma.employee.create({ data: { employeeCode: 'OLD1', fullName: 'Người cũ' } });
    const hash = await bcrypt.hash('Pass@12345', 4);
    for (const [k, role] of [
      ['admin', Role.ADMIN_HR],
      ['manager', Role.MANAGER],
      ['employee', Role.EMPLOYEE],
    ] as const) {
      await prisma.user.create({ data: { email: `${k}@xl.test`, passwordHash: hash, role } });
    }
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    for (const k of ['admin', 'manager', 'employee']) {
      const res = await http()
        .post('/api/auth/login')
        .send({ email: `${k}@xl.test`, password: 'Pass@12345' })
        .expect(200);
      tokens[k] = res.body.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('non-admin → 403, chưa đăng nhập → 401', async () => {
    for (const k of ['manager', 'employee']) {
      await http().get('/api/employees/import-template').set(auth(k)).expect(403);
      await http().get('/api/employees/export').set(auth(k)).expect(403);
      await upload(k, await xlsx([R('X1', 'A')])).expect(403);
    }
    await http().get('/api/employees/export').expect(401);
  });

  it('file mẫu mở được, có sheet hướng dẫn enum', async () => {
    const res = await download('/api/employees/import-template');
    expect(res.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.body);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Nhân viên', 'Hướng dẫn']);
    expect(wb.worksheets[0].getRow(1).getCell(1).value).toBe('Mã NV');
    const text = JSON.stringify(wb.worksheets[1].getSheetValues());
    expect(text).toContain('Chính thức');
    expect(text).toContain('Đã nghỉ');
    expect(text).toContain('Phòng Kinh doanh');
  });

  it('import 3 dòng hợp lệ (kể cả quản lý trong file) → 200, thấy trong danh sách', async () => {
    const buf = await xlsx([
      R('N01', 'Nguyễn A', {
        2: '1990-05-20',
        3: 'Nam',
        8: 'phòng kinh doanh',
        9: 'Nhân viên',
        10: 'N02',
        11: '15/01/2024',
        12: 'Thử việc',
      }),
      R('N02', 'Trần B', { 3: 'nữ', 10: 'OLD1' }),
      R('N03', 'Lê C', { 13: 'Đã nghỉ', 14: '2024-06-30', 11: '2024-01-01' }),
    ]);
    const res = await upload('admin', buf).expect(200);
    expect(res.body).toEqual({ created: 3 });
    const list = await http().get('/api/employees?q=N0&pageSize=50').set(auth('admin')).expect(200);
    expect(list.body.items.map((e: { employeeCode: string }) => e.employeeCode)).toEqual([
      'N01',
      'N02',
      'N03',
    ]);
    const n1 = list.body.items[0];
    expect(n1).toMatchObject({
      dateOfBirth: '1990-05-20',
      gender: 'NAM',
      startDate: '2024-01-15',
      employmentType: 'THU_VIEC',
      department: { name: 'Phòng Kinh doanh' },
      position: { name: 'Nhân viên' },
      manager: { employeeCode: 'N02' },
    });
    expect(list.body.items[1].manager.employeeCode).toBe('OLD1');
    expect(list.body.items[2]).toMatchObject({ status: 'DA_NGHI', terminationDate: '2024-06-30' });
  });

  it('file có dòng sai → 422 báo đúng số dòng, không ghi dòng nào', async () => {
    const before = await prisma.employee.count();
    const buf = await xlsx([
      R('G01', 'Hợp lệ'), // dòng 2
      R('G02', ''), // dòng 3: thiếu họ tên
      R('G03', 'PB sai', { 8: 'Phòng không có' }), // dòng 4
      R('N01', 'Trùng DB'), // dòng 5: trùng mã đã có
      R('G01', 'Trùng file'), // dòng 6: trùng dòng 2
      R('G06', 'Quản lý lạ', { 10: 'ZZZ' }), // dòng 7
      R('G07', 'Enum sai', { 3: 'Robot', 12: 'abc' }), // dòng 8
    ]);
    const res = await upload('admin', buf).expect(422);
    const rows = res.body.errors.map((e: { row: number }) => e.row);
    expect(new Set(rows)).toEqual(new Set([3, 4, 5, 6, 7, 8]));
    expect(res.body.errors.find((e: { row: number }) => e.row === 3).message).toMatch(/Họ tên/);
    expect(res.body.errors.find((e: { row: number }) => e.row === 4).message).toMatch(/Phòng ban/);
    expect(res.body.errors.find((e: { row: number }) => e.row === 5).message).toMatch(/đã tồn tại/);
    expect(res.body.errors.find((e: { row: number }) => e.row === 6).message).toMatch(/dòng 2/);
    expect(await prisma.employee.count()).toBe(before);
    expect(await prisma.employee.findUnique({ where: { employeeCode: 'G01' } })).toBeNull();
  });

  it('vòng lặp quản lý trong file, file rỗng, thiếu cột, không phải xlsx, thiếu file', async () => {
    const loop = await upload(
      'admin',
      await xlsx([R('L1', 'A', { 10: 'L2' }), R('L2', 'B', { 10: 'L1' })]),
    ).expect(422);
    expect(loop.body.errors.length).toBe(2);
    await upload('admin', await xlsx([])).expect(400);
    await upload('admin', await xlsx([['A', 'B']], ['Mã NV', 'Phòng ban'])).expect(400);
    await upload('admin', Buffer.from('không phải excel')).expect(400);
    await http().post('/api/employees/import').set(auth('admin')).expect(400);
  });

  it('export theo bộ lọc, đủ cột', async () => {
    const all = await download('/api/employees/export');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(all.body);
    const ws = wb.worksheets[0];
    expect((ws.getRow(1).values as string[]).slice(1)).toEqual(HEAD);
    expect(ws.rowCount).toBe(1 + 4); // OLD1 + N01..N03

    const active = await download('/api/employees/export?status=DANG_LAM');
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(active.body);
    expect(wb2.worksheets[0].rowCount).toBe(1 + 3);

    const q = await download('/api/employees/export?q=Nguy%E1%BB%85n');
    const wb3 = new ExcelJS.Workbook();
    await wb3.xlsx.load(q.body);
    expect(wb3.worksheets[0].getRow(2).getCell(1).value).toBe('N01');
    expect(wb3.worksheets[0].rowCount).toBe(2);
  });

  it('quản lý ghi theo họ tên (trong DB và trong file, không phân biệt hoa/dấu)', async () => {
    const buf = await xlsx([
      R('M01', 'Phạm Sếp'),
      R('M02', 'Nhân viên 1', { 10: 'pham sep' }), // tên người trong file
      R('M03', 'Nhân viên 2', { 10: 'NGƯỜI CŨ' }), // tên người trong DB
    ]);
    await upload('admin', buf).expect(200);
    const m2 = await prisma.employee.findUnique({
      where: { employeeCode: 'M02' },
      include: { manager: true },
    });
    const m3 = await prisma.employee.findUnique({
      where: { employeeCode: 'M03' },
      include: { manager: true },
    });
    expect(m2?.manager?.employeeCode).toBe('M01');
    expect(m3?.manager?.employeeCode).toBe('OLD1');
  });

  it('tên quản lý trùng nhiều nhân viên → 422, tên không khớp ai → vẫn báo không tồn tại', async () => {
    await prisma.employee.create({ data: { employeeCode: 'D01', fullName: 'Trùng Tên' } });
    await prisma.employee.create({ data: { employeeCode: 'D02', fullName: 'Trung ten' } });
    const before = await prisma.employee.count();
    const res = await upload(
      'admin',
      await xlsx([
        R('E01', 'A', { 10: 'Trùng Tên' }), // dòng 2
        R('E02', 'B', { 10: 'Không Ai Cả' }), // dòng 3
        R('E03', 'C', { 10: 'D01' }), // dòng 4: mã vẫn ưu tiên, hợp lệ
      ]),
    ).expect(422);
    const err = (row: number) =>
      res.body.errors.find((e: { row: number }) => e.row === row)?.message;
    expect(err(2)).toMatch(/trùng nhiều nhân viên, hãy ghi mã NV/);
    expect(err(3)).toMatch(/không tồn tại/);
    expect(err(4)).toBeUndefined();
    expect(await prisma.employee.count()).toBe(before);
  });

  it('điền file lấy từ import-template rồi import; ngày dạng serial Excel', async () => {
    const res = await download('/api/employees/import-template');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.body);
    const ws = wb.worksheets[0];
    expect(ws.rowCount).toBe(1); // không còn dòng ví dụ trong sheet dữ liệu
    ws.addRow(R('T01', 'Mẫu Một', { 8: 'Phòng Kinh doanh' }));
    ws.addRow(R('T02', 'Mẫu Hai', { 10: 'T01' }));
    const r4 = ws.addRow(R('T03', 'Mẫu Ba', { 10: 'Mẫu Một' }));
    r4.getCell(12).value = 45306 as unknown as string; // 2024-01-15
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    await upload('admin', buf).expect(200);
    const t3 = await prisma.employee.findUnique({
      where: { employeeCode: 'T03' },
      include: { manager: true },
    });
    expect(t3?.manager?.employeeCode).toBe('T01');
    expect(t3?.startDate?.toISOString().slice(0, 10)).toBe('2024-01-15');
  });
});
