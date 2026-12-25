import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuthUser } from '../auth/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccountDto, UpdateAccountDto } from './dto';

// Không bao giờ trả passwordHash.
const select = {
  id: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  employee: { select: { id: true, employeeCode: true, fullName: true, status: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  list(employeeId?: string) {
    return this.prisma.user.findMany({
      where: employeeId ? { employeeId } : {},
      select,
      orderBy: { email: 'asc' },
    });
  }

  async create(dto: CreateAccountDto) {
    const emp = await this.prisma.employee.findUnique({ where: { id: dto.employeeId } });
    if (!emp) throw new NotFoundException('Không tìm thấy nhân viên');
    if (emp.status !== 'DANG_LAM') {
      throw new BadRequestException('Không thể tạo tài khoản cho nhân viên đã nghỉ việc');
    }
    const email = emp.email?.trim().toLowerCase();
    if (!email) {
      throw new BadRequestException(
        'Nhân viên chưa có email. Hãy cập nhật email trước khi tạo tài khoản',
      );
    }
    const passwordHash = await bcrypt.hash(dto.password, 10);
    try {
      return await this.prisma.user.create({
        data: { email, passwordHash, role: dto.role, employeeId: emp.id },
        select,
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const target = String((e.meta as { target?: unknown })?.target ?? '');
        throw new ConflictException(
          target.includes('employeeId')
            ? 'Nhân viên này đã có tài khoản'
            : 'Email đã được dùng cho một tài khoản khác',
        );
      }
      throw e;
    }
  }

  async update(actor: AuthUser, id: string, dto: UpdateAccountDto) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Không tìm thấy tài khoản');
    const nextRole = dto.role ?? target.role;
    const nextActive = dto.isActive ?? target.isActive;
    if (id === actor.id && (nextRole !== Role.ADMIN_HR || !nextActive)) {
      throw new BadRequestException('Không thể tự hạ quyền hoặc tự khóa tài khoản của mình');
    }
    // Luôn còn ít nhất 1 Admin/HR đang hoạt động.
    const losesAdmin =
      target.role === Role.ADMIN_HR &&
      target.isActive &&
      (nextRole !== Role.ADMIN_HR || !nextActive);
    if (losesAdmin) {
      const others = await this.prisma.user.count({
        where: { role: Role.ADMIN_HR, isActive: true, id: { not: id } },
      });
      if (others === 0) {
        throw new BadRequestException('Phải còn ít nhất một tài khoản Admin/HR đang hoạt động');
      }
    }
    return this.prisma.user.update({
      where: { id },
      data: { role: dto.role, isActive: dto.isActive },
      select,
    });
  }

  async resetPassword(id: string, newPassword: string) {
    const target = await this.prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!target) throw new NotFoundException('Không tìm thấy tài khoản');
    await this.prisma.user.update({
      where: { id },
      data: { passwordHash: await bcrypt.hash(newPassword, 10) },
    });
    return { ok: true };
  }
}
