import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../auth/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEmployeeDto, ListEmployeesQuery, UpdateEmployeeDto } from './dto';

const include = {
  department: { select: { id: true, name: true } },
  position: { select: { id: true, name: true } },
  manager: { select: { id: true, employeeCode: true, fullName: true } },
} satisfies Prisma.EmployeeInclude;

type EmployeeRow = Prisma.EmployeeGetPayload<{ include: typeof include }>;

const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const toDate = (s?: string | null) => (s ? new Date(`${s}T00:00:00.000Z`) : s);

function validDate(s?: string | null, label = 'Ngày') {
  if (!s) return;
  const d = new Date(`${s}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
    throw new BadRequestException(`${label} không hợp lệ`);
  }
}

@Injectable()
export class EmployeesService {
  constructor(private readonly prisma: PrismaService) {}

  // Nhân viên gắn với tài khoản đang đăng nhập (quan hệ User.employeeId).
  private async selfId(user: AuthUser): Promise<string | null> {
    const u = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { employeeId: true },
    });
    return u?.employeeId ?? null;
  }

  // Phạm vi xem: ADMIN_HR tất cả; MANAGER = phòng mình làm trưởng + báo cáo trực tiếp + bản thân;
  // EMPLOYEE chỉ bản thân.
  private async scope(
    user: AuthUser,
  ): Promise<{ where: Prisma.EmployeeWhereInput; selfId: string | null }> {
    if (user.role === Role.ADMIN_HR) return { where: {}, selfId: await this.selfId(user) };
    const selfId = await this.selfId(user);
    if (!selfId) return { where: { id: { in: [] } }, selfId };
    if (user.role === Role.MANAGER) {
      return {
        selfId,
        where: {
          OR: [{ id: selfId }, { managerId: selfId }, { department: { headId: selfId } }],
        },
      };
    }
    return { where: { id: selfId }, selfId };
  }

  // CCCD và tài khoản ngân hàng: chỉ ADMIN_HR và chính nhân viên đó.
  private present(e: EmployeeRow, user: AuthUser, selfId: string | null) {
    return this.toView(e, user.role === Role.ADMIN_HR || e.id === selfId);
  }

  private toView(e: EmployeeRow, sensitive: boolean) {
    const { dateOfBirth, startDate, terminationDate, nationalId, bankAccount, ...rest } = e;
    return {
      ...rest,
      dateOfBirth: ymd(dateOfBirth),
      startDate: ymd(startDate),
      terminationDate: ymd(terminationDate),
      ...(sensitive ? { nationalId, bankAccount } : {}),
    };
  }

  private filter(
    q: ListEmployeesQuery,
    scoped: Prisma.EmployeeWhereInput,
  ): Prisma.EmployeeWhereInput {
    const and: Prisma.EmployeeWhereInput[] = [scoped];
    if (q.departmentId) and.push({ departmentId: q.departmentId });
    if (q.status) and.push({ status: q.status });
    if (q.q) {
      const c = { contains: q.q, mode: 'insensitive' as const };
      and.push({
        OR: [{ employeeCode: c }, { fullName: c }, { phone: c }, { email: c }],
      });
    }
    return { AND: and };
  }

  // Toàn bộ kết quả theo bộ lọc, không phân trang (dùng cho export của ADMIN_HR).
  listAll(q: ListEmployeesQuery) {
    return this.prisma.employee.findMany({
      where: this.filter(q, {}),
      include,
      orderBy: [{ employeeCode: 'asc' }],
    });
  }

  async list(user: AuthUser, q: ListEmployeesQuery) {
    const { where: scoped, selfId } = await this.scope(user);
    const where = this.filter(q, scoped);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.employee.count({ where }),
      this.prisma.employee.findMany({
        where,
        include,
        orderBy: [{ employeeCode: 'asc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return {
      items: rows.map((r) => this.present(r, user, selfId)),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  async get(user: AuthUser, id: string) {
    const { where, selfId } = await this.scope(user);
    // Ngoài phạm vi → 404 (không lộ việc bản ghi có tồn tại).
    const e = await this.prisma.employee.findFirst({ where: { AND: [where, { id }] }, include });
    if (!e) throw new NotFoundException('Không tìm thấy nhân viên');
    return this.present(e, user, selfId);
  }

  options(withoutAccount = false) {
    return this.prisma.employee.findMany({
      where: { status: 'DANG_LAM', ...(withoutAccount && { user: null }) },
      select: { id: true, employeeCode: true, fullName: true },
      orderBy: { fullName: 'asc' },
    });
  }

  async create(dto: CreateEmployeeDto) {
    await this.validate(dto);
    const created = await this.guard(() =>
      this.prisma.employee.create({
        data: this.data(dto) as Prisma.EmployeeUncheckedCreateInput,
        include,
      }),
    );
    return this.toView(created, true);
  }

  async update(id: string, dto: UpdateEmployeeDto) {
    await this.validate(dto, id);
    const updated = await this.guard(() =>
      this.prisma.$transaction(async (tx) => {
        // Email đăng nhập = email nhân viên: đồng bộ sang User nếu đã có tài khoản.
        if (dto.email !== undefined) {
          const account = await tx.user.findUnique({ where: { employeeId: id } });
          if (account) {
            const next = dto.email?.trim().toLowerCase();
            if (!next) {
              throw new BadRequestException(
                'Không thể xóa email của nhân viên đã có tài khoản đăng nhập',
              );
            }
            if (next !== account.email) {
              const dup = await tx.user.findUnique({ where: { email: next } });
              if (dup && dup.id !== account.id) {
                throw new ConflictException('Email đã được dùng cho một tài khoản khác');
              }
              await tx.user.update({ where: { id: account.id }, data: { email: next } });
            }
          }
        }
        return tx.employee.update({ where: { id }, data: this.data(dto), include });
      }),
    );
    return this.toView(updated, true);
  }

  async terminate(id: string, date: string) {
    validDate(date, 'Ngày nghỉ việc');
    const e = await this.prisma.employee.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Không tìm thấy nhân viên');
    if (e.status === 'DA_NGHI') throw new BadRequestException('Nhân viên đã nghỉ việc');
    if (e.startDate && ymd(e.startDate)! > date) {
      throw new BadRequestException('Ngày nghỉ việc không được trước ngày vào làm');
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      // Tự khóa tài khoản đăng nhập của nhân viên nghỉ việc (cùng transaction).
      const account = await tx.user.findUnique({ where: { employeeId: id } });
      if (account?.isActive) {
        if (account.role === Role.ADMIN_HR) {
          const others = await tx.user.count({
            where: { role: Role.ADMIN_HR, isActive: true, id: { not: account.id } },
          });
          if (others === 0) {
            throw new BadRequestException(
              'Không thể cho nghỉ việc: đây là tài khoản Admin/HR đang hoạt động cuối cùng của hệ thống',
            );
          }
        }
        await tx.user.update({ where: { id: account.id }, data: { isActive: false } });
      }
      return tx.employee.update({
        where: { id },
        data: { status: 'DA_NGHI', terminationDate: toDate(date) as Date },
        include,
      });
    });
    return this.toView(updated, true);
  }

  private data(dto: CreateEmployeeDto) {
    const { dateOfBirth, startDate, ...rest } = dto;
    return {
      ...rest,
      ...(dateOfBirth !== undefined && { dateOfBirth: toDate(dateOfBirth) }),
      ...(startDate !== undefined && { startDate: toDate(startDate) }),
    };
  }

  private async validate(dto: CreateEmployeeDto, id?: string) {
    validDate(dto.dateOfBirth, 'Ngày sinh');
    validDate(dto.startDate, 'Ngày vào làm');
    if (dto.departmentId) {
      const d = await this.prisma.department.findUnique({ where: { id: dto.departmentId } });
      if (!d) throw new BadRequestException('Phòng ban không tồn tại');
    }
    if (dto.positionId) {
      const p = await this.prisma.position.findUnique({ where: { id: dto.positionId } });
      if (!p) throw new BadRequestException('Chức danh không tồn tại');
    }
    if (dto.managerId) {
      if (dto.managerId === id) throw new BadRequestException('Không thể tự làm quản lý của mình');
      const m = await this.prisma.employee.findUnique({ where: { id: dto.managerId } });
      if (!m) throw new BadRequestException('Quản lý trực tiếp không tồn tại');
      // Chặn vòng lặp quản lý (A quản lý B, B quản lý A...).
      let cur: string | null = m.managerId;
      for (let i = 0; id && cur && i < 100; i++) {
        if (cur === id) throw new BadRequestException('Quản lý trực tiếp tạo thành vòng lặp');
        cur =
          (
            await this.prisma.employee.findUnique({
              where: { id: cur },
              select: { managerId: true },
            })
          )?.managerId ?? null;
      }
    }
  }

  private async guard<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2002') {
          const target = String((e.meta as { target?: unknown })?.target ?? '');
          if (target.includes('email')) {
            throw new ConflictException('Email đã được dùng cho một tài khoản khác');
          }
          throw new BadRequestException('Mã nhân viên đã tồn tại');
        }
        if (e.code === 'P2025') throw new NotFoundException('Không tìm thấy nhân viên');
      }
      throw e;
    }
  }
}
