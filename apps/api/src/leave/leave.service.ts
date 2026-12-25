import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LeaveStatus, Prisma, Role } from '@prisma/client';
import { AuthUser } from '../auth/current-user.decorator';
import { EmployeesService } from '../employees/employees.service';
import { PrismaService } from '../prisma/prisma.service';
import { countLeaveDays, LeaveDaysError } from './count-days';
import {
  CreateLeaveRequestDto,
  CreateLeaveTypeDto,
  DecisionDto,
  LeaveRangeDto,
  UpdateLeaveTypeDto,
} from './dto';

const DEFAULT_TOTAL_DAYS = 12;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const utc = (s: string) => new Date(`${s}T00:00:00.000Z`);
// Năm hiện tại theo múi giờ Asia/Ho_Chi_Minh.
const currentYear = () =>
  Number(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric' }).format(
      new Date(),
    ),
  );
// Làm tròn tránh lỗi số thực (chỉ có bội số của 0,5).
const r = (n: number) => Math.round(n * 10) / 10;

const requestInclude = {
  type: { select: { id: true, name: true, deductsBalance: true } },
  employee: {
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      department: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.LeaveRequestInclude;
type RequestRow = Prisma.LeaveRequestGetPayload<{ include: typeof requestInclude }>;

@Injectable()
export class LeaveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly employees: EmployeesService,
  ) {}

  // ---------- Loại nghỉ ----------
  listTypes() {
    return this.prisma.leaveType.findMany({ orderBy: { createdAt: 'asc' } });
  }

  async createType(dto: CreateLeaveTypeDto) {
    return this.guardType(() => this.prisma.leaveType.create({ data: dto }));
  }

  async updateType(id: string, dto: UpdateLeaveTypeDto) {
    return this.guardType(() => this.prisma.leaveType.update({ where: { id }, data: dto }));
  }

  async deleteType(id: string) {
    const used = await this.prisma.leaveRequest.count({ where: { typeId: id } });
    if (used > 0) throw new BadRequestException('Loại nghỉ đã có đơn, không thể xóa');
    await this.guardType(() => this.prisma.leaveType.delete({ where: { id } }));
  }

  private async guardType<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2002') throw new BadRequestException('Tên loại nghỉ đã tồn tại');
        if (e.code === 'P2025') throw new NotFoundException('Không tìm thấy loại nghỉ');
      }
      throw e;
    }
  }

  // ---------- Quỹ phép ----------
  private async ensureBalance(employeeId: string, year: number) {
    await this.prisma.leaveBalance.createMany({
      data: [{ employeeId, year, totalDays: DEFAULT_TOTAL_DAYS }],
      skipDuplicates: true,
    });
    return this.prisma.leaveBalance.findUniqueOrThrow({
      where: { employeeId_year: { employeeId, year } },
    });
  }

  private async usage(employeeId: string, year: number) {
    const rows = await this.prisma.leaveRequest.groupBy({
      by: ['status'],
      where: {
        employeeId,
        status: { in: [LeaveStatus.APPROVED, LeaveStatus.PENDING] },
        type: { deductsBalance: true },
        fromDate: { gte: utc(`${year}-01-01`), lte: utc(`${year}-12-31`) },
      },
      _sum: { days: true },
    });
    const sum = (s: LeaveStatus) => rows.find((x) => x.status === s)?._sum.days ?? 0;
    return { used: r(sum('APPROVED')), pending: r(sum('PENDING')) };
  }

  async balanceOf(employeeId: string, year = currentYear()) {
    const [bal, u] = await Promise.all([
      this.ensureBalance(employeeId, year),
      this.usage(employeeId, year),
    ]);
    return {
      employeeId,
      year,
      totalDays: bal.totalDays,
      usedDays: u.used,
      pendingDays: u.pending,
      remainingDays: r(bal.totalDays - u.used), // có thể âm (vượt quỹ không bị chặn)
    };
  }

  async myEmployeeId(user: AuthUser): Promise<string> {
    const u = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { employeeId: true },
    });
    if (!u?.employeeId) throw new BadRequestException('Tài khoản chưa gắn với hồ sơ nhân viên');
    return u.employeeId;
  }

  async myBalance(user: AuthUser, year?: number) {
    return this.balanceOf(await this.myEmployeeId(user), year);
  }

  // Cho trang chi tiết nhân viên: dùng chung phạm vi xem hồ sơ (ngoài phạm vi → 404).
  async employeeBalance(user: AuthUser, employeeId: string, year?: number) {
    await this.employees.get(user, employeeId);
    return this.balanceOf(employeeId, year);
  }

  async listBalances(year = currentYear()) {
    const emps = await this.prisma.employee.findMany({
      where: { status: 'DANG_LAM' },
      select: { id: true, employeeCode: true, fullName: true },
      orderBy: { employeeCode: 'asc' },
    });
    const items = await Promise.all(
      emps.map(async (e) => ({ employee: e, ...(await this.balanceOf(e.id, year)) })),
    );
    return { year, items };
  }

  async setTotal(employeeId: string, year: number, totalDays: number) {
    const e = await this.prisma.employee.findUnique({ where: { id: employeeId } });
    if (!e) throw new NotFoundException('Không tìm thấy nhân viên');
    await this.prisma.leaveBalance.upsert({
      where: { employeeId_year: { employeeId, year } },
      update: { totalDays },
      create: { employeeId, year, totalDays },
    });
    return this.balanceOf(employeeId, year);
  }

  // ---------- Đơn nghỉ ----------
  private compute(dto: LeaveRangeDto) {
    let days: number;
    try {
      days = countLeaveDays(dto.fromDate, dto.toDate, dto.halfDay);
    } catch (e) {
      if (e instanceof LeaveDaysError) throw new BadRequestException(e.message);
      throw e;
    }
    if (days <= 0) {
      throw new BadRequestException(
        'Khoảng nghỉ chỉ gồm Thứ 7/Chủ nhật nên không có ngày nghỉ nào',
      );
    }
    if (dto.fromDate.slice(0, 4) !== dto.toDate.slice(0, 4)) {
      throw new BadRequestException(
        'Đơn nghỉ không được vắt qua năm mới, vui lòng tách thành 2 đơn',
      );
    }
    return { days, year: Number(dto.fromDate.slice(0, 4)) };
  }

  private async view(rows: RequestRow[]) {
    // Cờ vượt quỹ: tính theo quỹ hiện tại, không tính chính đơn này vào phần đã dùng.
    const cache = new Map<string, Awaited<ReturnType<LeaveService['balanceOf']>>>();
    const out = [];
    for (const row of rows) {
      let exceedsBalance = false;
      let exceedDays = 0;
      if (row.type.deductsBalance && (row.status === 'PENDING' || row.status === 'APPROVED')) {
        const year = row.fromDate.getUTCFullYear();
        const key = `${row.employeeId}:${year}`;
        let b = cache.get(key);
        if (!b) cache.set(key, (b = await this.balanceOf(row.employeeId, year)));
        const remainingBefore =
          b.totalDays - (b.usedDays - (row.status === 'APPROVED' ? row.days : 0));
        exceedDays = r(Math.max(0, row.days - remainingBefore));
        exceedsBalance = exceedDays > 0;
      }
      const { fromDate, toDate, ...rest } = row;
      out.push({
        ...rest,
        fromDate: ymd(fromDate),
        toDate: ymd(toDate),
        exceedsBalance,
        exceedDays,
      });
    }
    return out;
  }

  async preview(user: AuthUser, dto: LeaveRangeDto) {
    const employeeId = await this.myEmployeeId(user);
    const { days, year } = this.compute(dto);
    const type = await this.prisma.leaveType.findUnique({ where: { id: dto.typeId } });
    if (!type) throw new BadRequestException('Loại nghỉ không tồn tại');
    const b = await this.balanceOf(employeeId, year);
    const exceedDays = type.deductsBalance ? r(Math.max(0, days - b.remainingDays)) : 0;
    return {
      days,
      year,
      deductsBalance: type.deductsBalance,
      balance: b,
      exceedsBalance: exceedDays > 0,
      exceedDays,
    };
  }

  async create(user: AuthUser, dto: CreateLeaveRequestDto) {
    const employeeId = await this.myEmployeeId(user);
    const emp = await this.prisma.employee.findUnique({ where: { id: employeeId } });
    if (!emp || emp.status !== 'DANG_LAM') throw new BadRequestException('Nhân viên đã nghỉ việc');
    const { days } = this.compute(dto);
    const type = await this.prisma.leaveType.findUnique({ where: { id: dto.typeId } });
    if (!type) throw new BadRequestException('Loại nghỉ không tồn tại');
    const row = await this.prisma.$transaction(
      async (tx) => {
        const clash = await tx.leaveRequest.findFirst({
          where: {
            employeeId,
            status: { in: [LeaveStatus.PENDING, LeaveStatus.APPROVED] },
            fromDate: { lte: utc(dto.toDate) },
            toDate: { gte: utc(dto.fromDate) },
          },
        });
        if (clash) {
          throw new BadRequestException(
            `Trùng ngày với đơn nghỉ khác (${ymd(clash.fromDate)} → ${ymd(clash.toDate)})`,
          );
        }
        return tx.leaveRequest.create({
          data: {
            employeeId,
            typeId: type.id,
            fromDate: utc(dto.fromDate),
            toDate: utc(dto.toDate),
            halfDay: dto.halfDay,
            reason: dto.reason ?? null,
            days,
          },
          include: requestInclude,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return (await this.view([row]))[0];
  }

  async mine(user: AuthUser, year?: number) {
    const employeeId = await this.myEmployeeId(user);
    const rows = await this.prisma.leaveRequest.findMany({
      where: {
        employeeId,
        ...(year && { fromDate: { gte: utc(`${year}-01-01`), lte: utc(`${year}-12-31`) } }),
      },
      include: requestInclude,
      orderBy: [{ fromDate: 'desc' }, { createdAt: 'desc' }],
    });
    return this.view(rows);
  }

  async cancel(user: AuthUser, id: string) {
    const employeeId = await this.myEmployeeId(user);
    const row = await this.prisma.leaveRequest.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Không tìm thấy đơn nghỉ');
    if (row.employeeId !== employeeId)
      throw new ForbiddenException('Bạn chỉ được hủy đơn của chính mình');
    // updateMany có điều kiện status để tránh đua với thao tác duyệt (T7).
    const res = await this.prisma.leaveRequest.updateMany({
      where: { id, status: LeaveStatus.PENDING },
      data: { status: LeaveStatus.CANCELLED, cancelledAt: new Date() },
    });
    if (res.count === 0) throw new BadRequestException('Chỉ hủy được đơn đang chờ duyệt');
    const updated = await this.prisma.leaveRequest.findUniqueOrThrow({
      where: { id },
      include: requestInclude,
    });
    return (await this.view([updated]))[0];
  }

  // ---------- Duyệt đơn (1 cấp) ----------
  // Điều kiện theo quan hệ: quản lý trực tiếp HOẶC trưởng phòng của nhân viên gửi đơn; ADMIN_HR duyệt tất cả.
  // Không ai tự duyệt đơn của chính mình (kể cả ADMIN_HR).
  private async selfEmployeeId(user: AuthUser): Promise<string | null> {
    const u = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { employeeId: true },
    });
    return u?.employeeId ?? null;
  }

  private async decidableWhere(user: AuthUser): Promise<Prisma.LeaveRequestWhereInput> {
    const selfId = await this.selfEmployeeId(user);
    const notSelf: Prisma.LeaveRequestWhereInput = selfId ? { employeeId: { not: selfId } } : {};
    if (user.role === Role.ADMIN_HR) return notSelf;
    if (!selfId) return { id: { in: [] } };
    return {
      ...notSelf,
      employee: { OR: [{ managerId: selfId }, { department: { headId: selfId } }] },
    };
  }

  async pending(user: AuthUser) {
    const rows = await this.prisma.leaveRequest.findMany({
      where: { status: LeaveStatus.PENDING, ...(await this.decidableWhere(user)) },
      include: requestInclude,
      orderBy: [{ fromDate: 'asc' }, { createdAt: 'asc' }],
    });
    return this.view(rows);
  }

  private async decide(
    user: AuthUser,
    id: string,
    status: 'APPROVED' | 'REJECTED',
    dto: DecisionDto,
  ) {
    const selfId = await this.selfEmployeeId(user);
    const note = dto.note ?? null;
    if (status === 'REJECTED' && !note)
      throw new BadRequestException('Vui lòng nhập lý do từ chối');
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.leaveRequest.findUnique({ where: { id } });
      if (!row) throw new NotFoundException('Không tìm thấy đơn nghỉ');
      const allowed = await tx.leaveRequest.count({
        where: { AND: [{ id }, await this.decidableWhere(user)] },
      });
      if (!allowed) throw new ForbiddenException('Bạn không có quyền xử lý đơn này');
      // Điều kiện status trong WHERE: hai người duyệt cùng lúc thì chỉ một người thành công.
      const res = await tx.leaveRequest.updateMany({
        where: { id, status: LeaveStatus.PENDING },
        data: { status, approverId: selfId, approverNote: note, decidedAt: new Date() },
      });
      if (res.count === 0) throw new BadRequestException('Chỉ xử lý được đơn đang chờ duyệt');
    });
    // Quỹ phép = tổng ngày các đơn APPROVED của loại có deductsBalance → trừ quỹ diễn ra cùng giao dịch này.
    const updated = await this.prisma.leaveRequest.findUniqueOrThrow({
      where: { id },
      include: requestInclude,
    });
    return (await this.view([updated]))[0];
  }

  approve(user: AuthUser, id: string, dto: DecisionDto) {
    return this.decide(user, id, 'APPROVED', dto);
  }

  reject(user: AuthUser, id: string, dto: DecisionDto) {
    return this.decide(user, id, 'REJECTED', dto);
  }

  // Ai nghỉ hôm nay (đơn APPROVED phủ ngày). `date` chỉ để test/tra cứu; mặc định hôm nay theo giờ VN.
  async today(user: AuthUser, date?: string) {
    const day =
      date ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    const selfId = await this.selfEmployeeId(user);
    let scope: Prisma.LeaveRequestWhereInput = {};
    if (user.role !== Role.ADMIN_HR) {
      scope = selfId
        ? {
            employeeId: { not: selfId },
            employee: { OR: [{ managerId: selfId }, { department: { headId: selfId } }] },
          }
        : { id: { in: [] } };
    }
    const rows = await this.prisma.leaveRequest.findMany({
      where: {
        status: LeaveStatus.APPROVED,
        fromDate: { lte: utc(day) },
        toDate: { gte: utc(day) },
        ...scope,
      },
      include: requestInclude,
      orderBy: [{ employee: { employeeCode: 'asc' } }],
    });
    return {
      date: day,
      items: rows.map((r) => ({
        id: r.id,
        employee: r.employee,
        type: { id: r.type.id, name: r.type.name },
        fromDate: ymd(r.fromDate),
        toDate: ymd(r.toDate),
        halfDay: r.halfDay,
        days: r.days,
      })),
    };
  }
}
