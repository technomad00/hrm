import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { EmployeeStatus, EmploymentType, Gender, Prisma } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import * as ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEmployeeDto } from './dto';
import { EmployeesService } from './employees.service';
import { ListEmployeesQuery } from './dto';

const MAX_ROWS = 1000;

const GENDER_LABEL: Record<Gender, string> = { NAM: 'Nam', NU: 'Nữ', KHAC: 'Khác' };
const TYPE_LABEL: Record<EmploymentType, string> = {
  CHINH_THUC: 'Chính thức',
  THU_VIEC: 'Thử việc',
  CTV: 'Cộng tác viên',
  THUC_TAP: 'Thực tập',
};
const STATUS_LABEL: Record<EmployeeStatus, string> = { DANG_LAM: 'Đang làm', DA_NGHI: 'Đã nghỉ' };

type Key =
  | 'employeeCode'
  | 'fullName'
  | 'dateOfBirth'
  | 'gender'
  | 'nationalId'
  | 'phone'
  | 'email'
  | 'address'
  | 'department'
  | 'position'
  | 'manager'
  | 'startDate'
  | 'employmentType'
  | 'status'
  | 'terminationDate'
  | 'bankAccount'
  | 'note';

const COLUMNS: { key: Key; header: string; width: number }[] = [
  { key: 'employeeCode', header: 'Mã NV', width: 12 },
  { key: 'fullName', header: 'Họ tên', width: 26 },
  { key: 'dateOfBirth', header: 'Ngày sinh', width: 13 },
  { key: 'gender', header: 'Giới tính', width: 11 },
  { key: 'nationalId', header: 'CCCD', width: 16 },
  { key: 'phone', header: 'Số điện thoại', width: 15 },
  { key: 'email', header: 'Email', width: 26 },
  { key: 'address', header: 'Địa chỉ', width: 30 },
  { key: 'department', header: 'Phòng ban', width: 20 },
  { key: 'position', header: 'Chức danh', width: 20 },
  { key: 'manager', header: 'Quản lý trực tiếp (mã NV hoặc họ tên)', width: 22 },
  { key: 'startDate', header: 'Ngày vào làm', width: 14 },
  { key: 'employmentType', header: 'Loại hình', width: 15 },
  { key: 'status', header: 'Trạng thái', width: 12 },
  { key: 'terminationDate', header: 'Ngày nghỉ việc', width: 14 },
  { key: 'bankAccount', header: 'Tài khoản ngân hàng', width: 22 },
  { key: 'note', header: 'Ghi chú', width: 28 },
];
const REQUIRED: Key[] = ['employeeCode', 'fullName'];

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

// Bảng tra: nhãn tiếng Việt (không phân biệt hoa thường/dấu) hoặc mã enum → giá trị enum.
function enumLookup<T extends string>(labels: Record<T, string>) {
  const m = new Map<string, T>();
  for (const k of Object.keys(labels) as T[]) {
    m.set(fold(labels[k]), k);
    m.set(fold(k), k);
  }
  return m;
}
const GENDERS = enumLookup(GENDER_LABEL);
const TYPES = enumLookup(TYPE_LABEL);
const STATUSES = enumLookup(STATUS_LABEL);

export interface RowError {
  row: number;
  message: string;
}

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('richText' in v)
      return v.richText
        .map((r) => r.text)
        .join('')
        .trim();
    if ('result' in v) return cellText(v.result as ExcelJS.CellValue);
    if ('text' in v) return cellText(v.text as ExcelJS.CellValue);
    if ('error' in v) return '';
    return '';
  }
  return String(v).trim();
}

// Chấp nhận YYYY-MM-DD, DD/MM/YYYY, D/M/YYYY. Trả null nếu không hợp lệ.
function parseDate(s: string): string | null {
  let y: string, m: string, d: string;
  if (/^\d{1,6}$/.test(s)) {
    // Số serial của Excel (ngày 1 = 1900-01-01, đã bù lỗi năm nhuận 1900).
    const n = Number(s);
    if (n < 1 || n > 2958465) return null;
    return new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10);
  }
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (r) [, y, m, d] = r;
  else if ((r = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) [, d, m, y] = r;
  else return null;
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const dt = new Date(`${iso}T00:00:00.000Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === iso ? iso : null;
}

const toDate = (s: string | null) => (s ? new Date(`${s}T00:00:00.000Z`) : null);

interface ParsedRow {
  row: number;
  data: CreateEmployeeDto;
  status: EmployeeStatus;
  terminationDate: string | null;
  managerCode: string | null;
}

@Injectable()
export class EmployeesExcelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly employees: EmployeesService,
  ) {}

  async template(): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Nhân viên');
    this.header(ws);
    // Cột ngày/CCCD/SĐT dạng văn bản để Excel không đổi định dạng.
    for (const k of [
      'dateOfBirth',
      'startDate',
      'terminationDate',
      'nationalId',
      'phone',
      'bankAccount',
    ] as Key[]) {
      ws.getColumn(COLUMNS.findIndex((c) => c.key === k) + 1).numFmt = '@';
    }

    const guide = wb.addWorksheet('Hướng dẫn');
    guide.columns = [
      { header: 'Cột', width: 28 },
      { header: 'Giá trị / quy tắc', width: 70 },
    ];
    guide.getRow(1).font = { bold: true };
    const rows: [string, string][] = [
      [
        'Bắt buộc',
        'Mã NV, Họ tên. Mã NV không được trùng với nhân viên đã có hoặc trùng trong file.',
      ],
      ['Giới tính', Object.values(GENDER_LABEL).join(' | ')],
      ['Loại hình (mặc định Chính thức)', Object.values(TYPE_LABEL).join(' | ')],
      [
        'Trạng thái (mặc định Đang làm)',
        Object.values(STATUS_LABEL).join(' | ') + ' (Đã nghỉ yêu cầu Ngày nghỉ việc)',
      ],
      ['Ngày', 'YYYY-MM-DD (vd 2024-01-15) hoặc DD/MM/YYYY; hoặc ô ngày của Excel.'],
      [
        'Phòng ban / Chức danh',
        'Ghi tên đã có trong hệ thống (không phân biệt hoa thường, dấu). Để trống nếu không có.',
      ],
      [
        'Quản lý trực tiếp',
        'Ghi Mã NV hoặc họ tên của người quản lý (đã có trong hệ thống hoặc nằm trong cùng file). Nếu giá trị không khớp mã NV nào thì tra theo họ tên; tên trùng nhiều người thì phải ghi mã NV.',
      ],
      [
        'Lưu ý',
        'Chỉ thêm mới. Nếu có bất kỳ dòng nào lỗi thì không dòng nào được ghi. Tối đa ' +
          MAX_ROWS +
          ' dòng. Dòng 1 là tiêu đề, dữ liệu bắt đầu từ dòng 2.',
      ],
      [
        'Phòng ban hiện có',
        (await this.prisma.department.findMany({ orderBy: { name: 'asc' } }))
          .map((d) => d.name)
          .join(' | ') || '(chưa có)',
      ],
      [
        'Chức danh hiện có',
        (await this.prisma.position.findMany({ orderBy: { name: 'asc' } }))
          .map((p) => p.name)
          .join(' | ') || '(chưa có)',
      ],
    ];
    rows.forEach((r) => guide.addRow(r));
    guide.addRow([
      'Ví dụ một dòng dữ liệu',
      'NV001 | Nguyễn Văn A | 1990-05-20 | Nam | 012345678901 | 0901234567 | a@congty.vn | 12 Lê Lợi, Q1 | Phòng Kinh doanh | Nhân viên | (quản lý: mã NV hoặc họ tên) | 2024-01-15 | Chính thức | Đang làm | | 0123456789 - Vietcombank | Ghi chú',
    ]);
    guide.getColumn(2).alignment = { wrapText: true, vertical: 'top' };
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  async export(q: ListEmployeesQuery): Promise<Buffer> {
    const rows = await this.employees.listAll(q);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Nhân viên');
    this.header(ws);
    for (const e of rows) {
      ws.addRow([
        e.employeeCode,
        e.fullName,
        e.dateOfBirth,
        e.gender ? GENDER_LABEL[e.gender] : '',
        e.nationalId ?? '',
        e.phone ?? '',
        e.email ?? '',
        e.address ?? '',
        e.department?.name ?? '',
        e.position?.name ?? '',
        e.manager?.employeeCode ?? '',
        e.startDate,
        TYPE_LABEL[e.employmentType],
        STATUS_LABEL[e.status],
        e.terminationDate,
        e.bankAccount ?? '',
        e.note ?? '',
      ]);
    }
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  private header(ws: ExcelJS.Worksheet) {
    ws.columns = COLUMNS.map((c) => ({ header: c.header, width: c.width }));
    const h = ws.getRow(1);
    h.font = { bold: true };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }

  async import(buf: Buffer): Promise<{ created: number }> {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
    } catch {
      throw new BadRequestException('File không phải định dạng Excel (.xlsx) hợp lệ');
    }
    const ws = wb.getWorksheet('Nhân viên') ?? wb.worksheets[0];
    if (!ws) throw new BadRequestException('File không có sheet dữ liệu');

    // Ánh xạ cột theo tiêu đề ở dòng 1 (cho phép đổi thứ tự cột).
    const colOf = new Map<Key, number>();
    const headers = new Map(COLUMNS.map((c) => [fold(c.header), c.key]));
    ws.getRow(1).eachCell((cell, n) => {
      const k = headers.get(fold(cellText(cell.value)));
      if (k && !colOf.has(k)) colOf.set(k, n);
    });
    const missing = REQUIRED.filter((k) => !colOf.has(k)).map(
      (k) => COLUMNS.find((c) => c.key === k)!.header,
    );
    if (missing.length) {
      throw new BadRequestException(
        `Thiếu cột bắt buộc: ${missing.join(', ')}. Hãy dùng file mẫu.`,
      );
    }

    const [depts, poss, existing] = await Promise.all([
      this.prisma.department.findMany(),
      this.prisma.position.findMany(),
      this.prisma.employee.findMany({ select: { id: true, employeeCode: true, fullName: true } }),
    ]);
    const deptBy = new Map(depts.map((d) => [fold(d.name), d.id]));
    const posBy = new Map(poss.map((p) => [fold(p.name), p.id]));
    const existingIds = new Map(existing.map((e) => [e.employeeCode, e.id]));

    const errors: RowError[] = [];
    const parsed: ParsedRow[] = [];
    const seen = new Map<string, number>();
    let dataRows = 0;

    for (let r = 2; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const get = (k: Key) => {
        const c = colOf.get(k);
        return c ? cellText(row.getCell(c).value) : '';
      };
      if (COLUMNS.every((c) => !get(c.key))) continue; // dòng trống
      if (++dataRows > MAX_ROWS) {
        throw new BadRequestException(`File vượt quá ${MAX_ROWS} dòng dữ liệu`);
      }
      const errs: string[] = [];
      const date = (k: Key, label: string) => {
        const s = get(k);
        if (!s) return null;
        const d = parseDate(s);
        if (!d) errs.push(`${label} không hợp lệ (dùng YYYY-MM-DD hoặc DD/MM/YYYY)`);
        return d;
      };
      const pick = <T extends string>(k: Key, label: string, map: Map<string, T>) => {
        const s = get(k);
        if (!s) return undefined;
        const v = map.get(fold(s));
        if (!v) errs.push(`${label} không hợp lệ: "${s}"`);
        return v;
      };

      const code = get('employeeCode');
      if (code) {
        if (existingIds.has(code)) errs.push(`Mã NV "${code}" đã tồn tại trong hệ thống`);
        else if (seen.has(code)) errs.push(`Mã NV "${code}" trùng với dòng ${seen.get(code)}`);
        else seen.set(code, r);
      }
      const dateOfBirth = date('dateOfBirth', 'Ngày sinh');
      const startDate = date('startDate', 'Ngày vào làm');
      const terminationDate = date('terminationDate', 'Ngày nghỉ việc');
      const gender = pick('gender', 'Giới tính', GENDERS);
      const employmentType = pick('employmentType', 'Loại hình', TYPES);
      const status = pick('status', 'Trạng thái', STATUSES) ?? 'DANG_LAM';
      if (status === 'DA_NGHI' && !terminationDate)
        errs.push('Trạng thái Đã nghỉ cần có Ngày nghỉ việc');
      if (status === 'DANG_LAM' && terminationDate)
        errs.push('Ngày nghỉ việc chỉ dùng cho trạng thái Đã nghỉ');
      if (startDate && terminationDate && terminationDate < startDate) {
        errs.push('Ngày nghỉ việc không được trước ngày vào làm');
      }

      let departmentId: string | undefined;
      const dn = get('department');
      if (dn) {
        departmentId = deptBy.get(fold(dn));
        if (!departmentId) errs.push(`Phòng ban "${dn}" không tồn tại`);
      }
      let positionId: string | undefined;
      const pn = get('position');
      if (pn) {
        positionId = posBy.get(fold(pn));
        if (!positionId) errs.push(`Chức danh "${pn}" không tồn tại`);
      }

      const data = plainToInstance(CreateEmployeeDto, {
        employeeCode: code,
        fullName: get('fullName'),
        dateOfBirth,
        gender,
        nationalId: get('nationalId'),
        phone: get('phone'),
        email: get('email'),
        address: get('address'),
        departmentId,
        positionId,
        startDate,
        employmentType,
        bankAccount: get('bankAccount'),
        note: get('note'),
      });
      // Tái dùng quy tắc của CreateEmployeeDto (họ tên bắt buộc, độ dài, email...).
      for (const e of validateSync(data, { whitelist: true })) {
        errs.push(...Object.values(e.constraints ?? {}));
      }
      errs.forEach((message) => errors.push({ row: r, message }));
      parsed.push({ row: r, data, status, terminationDate, managerCode: get('manager') || null });
    }

    if (dataRows === 0) throw new BadRequestException('File không có dòng dữ liệu nào');

    // Quản lý trực tiếp: mã NV có sẵn hoặc nằm trong file; chặn vòng lặp trong file.
    const codesInFile = new Set(parsed.map((p) => p.data.employeeCode));
    const byName = new Map<string, Set<string>>();
    const addName = (name: string, code: string) => {
      const k = fold(name);
      if (!byName.has(k)) byName.set(k, new Set());
      byName.get(k)!.add(code);
    };
    for (const e of existing) addName(e.fullName, e.employeeCode);
    for (const p of parsed)
      if (p.data.employeeCode) addName(p.data.fullName ?? '', p.data.employeeCode);
    const ambiguous = new Set<ParsedRow>();
    for (const p of parsed) {
      const m = p.managerCode;
      if (!m || existingIds.has(m) || codesInFile.has(m)) continue;
      const hits = byName.get(fold(m));
      if (hits?.size === 1) p.managerCode = [...hits][0];
      else if (hits && hits.size > 1) ambiguous.add(p);
    }
    const managerOf = new Map(parsed.map((p) => [p.data.employeeCode, p.managerCode]));
    for (const p of parsed) {
      const m = p.managerCode;
      if (!m) continue;
      if (ambiguous.has(p)) {
        errors.push({
          row: p.row,
          message: 'Tên quản lý trùng nhiều nhân viên, hãy ghi mã NV',
        });
      } else if (m === p.data.employeeCode) {
        errors.push({ row: p.row, message: 'Không thể tự làm quản lý của mình' });
      } else if (!existingIds.has(m) && !managerOf.has(m)) {
        errors.push({ row: p.row, message: `Quản lý "${m}" không tồn tại` });
      } else {
        let cur: string | null | undefined = m;
        for (let i = 0; cur && i <= parsed.length; i++) {
          if (cur === p.data.employeeCode) {
            errors.push({ row: p.row, message: 'Quản lý trực tiếp tạo thành vòng lặp' });
            break;
          }
          cur = managerOf.get(cur);
        }
      }
    }

    if (errors.length) {
      errors.sort((a, b) => a.row - b.row);
      throw new HttpException(
        {
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          message: `File có ${new Set(errors.map((e) => e.row)).size} dòng lỗi, chưa ghi dòng nào`,
          errors,
        },
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const idByCode = new Map(existingIds);
        for (const p of parsed) {
          const { dateOfBirth, startDate, ...rest } = p.data;
          const created = await tx.employee.create({
            data: {
              ...rest,
              dateOfBirth: toDate(dateOfBirth ?? null),
              startDate: toDate(startDate ?? null),
              status: p.status,
              terminationDate: toDate(p.terminationDate),
            } as Prisma.EmployeeUncheckedCreateInput,
          });
          idByCode.set(p.data.employeeCode, created.id);
        }
        for (const p of parsed) {
          if (!p.managerCode) continue;
          await tx.employee.update({
            where: { id: idByCode.get(p.data.employeeCode)! },
            data: { managerId: idByCode.get(p.managerCode)! },
          });
        }
      });
    } catch (e) {
      // Race: mã NV vừa bị tạo ở nơi khác giữa lúc kiểm tra và ghi.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new BadRequestException('Có mã NV vừa bị trùng, vui lòng thử lại');
      }
      throw e;
    }
    return { created: parsed.length };
  }
}
