import { Injectable } from '@nestjs/common';
import { AssetStatus } from '@prisma/client';
import { AuthUser } from '../auth/current-user.decorator';
import { EXPIRING_DAYS, todayVN } from '../assets/assets.service';
import { LeaveService } from '../leave/leave.service';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 86_400_000;
// Tài sản không tính vào tổng giá trị.
const EXCLUDED_FROM_VALUE: AssetStatus[] = [AssetStatus.DISPOSED, AssetStatus.LOST];

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leave: LeaveService,
  ) {}

  async get(user: AuthUser) {
    const today = todayVN();
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const nextMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1));
    const month = monthStart.toISOString().slice(0, 7);
    const inMonth = { gte: monthStart, lt: nextMonth };

    const [active, byDept, joined, left, assetGroups, value, expiring, pending, onLeave] =
      await Promise.all([
        this.prisma.employee.count({ where: { status: 'DANG_LAM' } }),
        this.prisma.employee.groupBy({
          by: ['departmentId'],
          where: { status: 'DANG_LAM' },
          _count: { _all: true },
        }),
        this.prisma.employee.count({ where: { startDate: inMonth } }),
        this.prisma.employee.count({ where: { terminationDate: inMonth } }),
        this.prisma.asset.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.asset.aggregate({
          _sum: { purchasePrice: true },
          where: { status: { notIn: EXCLUDED_FROM_VALUE } },
        }),
        this.prisma.asset.count({
          where: {
            status: { notIn: EXCLUDED_FROM_VALUE },
            warrantyUntil: {
              gte: today,
              lte: new Date(today.getTime() + EXPIRING_DAYS * DAY_MS),
            },
          },
        }),
        this.prisma.leaveRequest.count({ where: { status: 'PENDING' } }),
        this.leave.today(user),
      ]);

    const depts = await this.prisma.department.findMany({
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    const deptCount = new Map(byDept.map((g) => [g.departmentId, g._count._all]));
    const byDepartment: { departmentId: string | null; name: string; count: number }[] = depts.map(
      (d) => ({
        departmentId: d.id,
        name: d.name,
        count: deptCount.get(d.id) ?? 0,
      }),
    );
    const noDept = deptCount.get(null) ?? 0;
    if (noDept) byDepartment.push({ departmentId: null, name: 'Chưa có phòng ban', count: noDept });

    const statusCount = new Map(assetGroups.map((g) => [g.status, g._count._all]));
    const byStatus = Object.values(AssetStatus).map((status) => ({
      status,
      count: statusCount.get(status) ?? 0,
    }));

    return {
      date: today.toISOString().slice(0, 10),
      employees: {
        active,
        byDepartment,
        month,
        joinedThisMonth: joined,
        leftThisMonth: left,
      },
      assets: {
        total: byStatus.reduce((s, x) => s + x.count, 0),
        byStatus,
        totalValue: Number(value._sum.purchasePrice ?? 0),
        warrantyExpiringSoon: expiring,
      },
      leave: {
        pendingRequests: pending,
        onLeaveToday: onLeave.items,
      },
    };
  }
}
