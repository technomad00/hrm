import { BadRequestException, Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/current-user.decorator';
import { EmployeesService } from '../employees/employees.service';
import { LeaveService } from '../leave/leave.service';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateMyProfileDto } from './dto';

const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

@Injectable()
export class MeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly employees: EmployeesService,
    private readonly leave: LeaveService,
  ) {}

  private async employeeId(user: AuthUser): Promise<string> {
    const u = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { employeeId: true },
    });
    if (!u?.employeeId) throw new BadRequestException('Tài khoản chưa gắn với hồ sơ nhân viên');
    return u.employeeId;
  }

  // Hồ sơ (kèm CCCD, tài khoản ngân hàng của chính mình), thiết bị đang giữ, số dư phép – 1 lần gọi.
  async overview(user: AuthUser) {
    const employeeId = await this.employeeId(user);
    const [profile, assets, balance, pendingRequests] = await Promise.all([
      this.employees.get(user, employeeId),
      this.prisma.asset.findMany({
        where: { currentHolderId: employeeId },
        include: { category: { select: { id: true, name: true } } },
        orderBy: { code: 'asc' },
      }),
      this.leave.balanceOf(employeeId),
      this.prisma.leaveRequest.count({ where: { employeeId, status: 'PENDING' } }),
    ]);
    return {
      profile,
      assets: assets.map((a) => ({
        id: a.id,
        code: a.code,
        name: a.name,
        category: a.category,
        brand: a.brand,
        model: a.model,
        serial: a.serial,
        status: a.status,
        warrantyUntil: ymd(a.warrantyUntil),
      })),
      leave: { balance, pendingRequests },
    };
  }

  async updateProfile(user: AuthUser, dto: UpdateMyProfileDto) {
    const employeeId = await this.employeeId(user);
    const data: { phone?: string | null; address?: string | null } = {};
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.address !== undefined) data.address = dto.address;
    if (Object.keys(data).length)
      await this.prisma.employee.update({ where: { id: employeeId }, data });
    return this.employees.get(user, employeeId);
  }
}
