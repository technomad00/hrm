import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateDepartmentDto,
  CreatePositionDto,
  UpdateDepartmentDto,
  UpdatePositionDto,
} from './dto';

const deptInclude = {
  head: { select: { id: true, employeeCode: true, fullName: true } },
  _count: { select: { employees: true } },
} satisfies Prisma.DepartmentInclude;

@Injectable()
export class OrgService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- Phòng ban ----
  listDepartments() {
    return this.prisma.department.findMany({ include: deptInclude, orderBy: { name: 'asc' } });
  }

  async createDepartment(dto: CreateDepartmentDto) {
    await this.assertEmployee(dto.headId);
    return this.guardUnique('Tên phòng ban đã tồn tại', () =>
      this.prisma.department.create({ data: dto, include: deptInclude }),
    );
  }

  async updateDepartment(id: string, dto: UpdateDepartmentDto) {
    await this.assertEmployee(dto.headId);
    return this.guardUnique('Tên phòng ban đã tồn tại', () =>
      this.prisma.department.update({ where: { id }, data: dto, include: deptInclude }),
    );
  }

  async deleteDepartment(id: string) {
    const d = await this.prisma.department.findUnique({
      where: { id },
      include: { _count: { select: { employees: true } } },
    });
    if (!d) throw new NotFoundException('Không tìm thấy phòng ban');
    if (d._count.employees > 0) {
      throw new BadRequestException(
        `Không thể xóa phòng ban "${d.name}" vì còn ${d._count.employees} nhân viên đang thuộc phòng ban này`,
      );
    }
    await this.guardFk('Không thể xóa phòng ban đang được sử dụng', () =>
      this.prisma.department.delete({ where: { id } }),
    );
  }

  // ---- Chức danh ----
  listPositions() {
    return this.prisma.position.findMany({
      include: { _count: { select: { employees: true } } },
      orderBy: { name: 'asc' },
    });
  }

  createPosition(dto: CreatePositionDto) {
    return this.guardUnique('Tên chức danh đã tồn tại', () =>
      this.prisma.position.create({ data: dto }),
    );
  }

  updatePosition(id: string, dto: UpdatePositionDto) {
    return this.guardUnique('Tên chức danh đã tồn tại', () =>
      this.prisma.position.update({ where: { id }, data: dto }),
    );
  }

  async deletePosition(id: string) {
    const p = await this.prisma.position.findUnique({
      where: { id },
      include: { _count: { select: { employees: true } } },
    });
    if (!p) throw new NotFoundException('Không tìm thấy chức danh');
    if (p._count.employees > 0) {
      throw new BadRequestException(
        `Không thể xóa chức danh "${p.name}" vì còn ${p._count.employees} nhân viên đang giữ chức danh này`,
      );
    }
    await this.guardFk('Không thể xóa chức danh đang được sử dụng', () =>
      this.prisma.position.delete({ where: { id } }),
    );
  }

  // ---- Danh sách nhân viên tối thiểu (chọn trưởng phòng) ----
  listEmployeeOptions() {
    return this.prisma.employee.findMany({
      select: { id: true, employeeCode: true, fullName: true },
      orderBy: { fullName: 'asc' },
    });
  }

  // ---- helpers ----
  private async assertEmployee(id?: string | null) {
    if (!id) return;
    const e = await this.prisma.employee.findUnique({ where: { id }, select: { id: true } });
    if (!e) throw new BadRequestException('Trưởng phòng không tồn tại');
  }

  private async guardUnique<T>(msg: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2002') throw new ConflictException(msg);
        if (e.code === 'P2025') throw new NotFoundException('Không tìm thấy bản ghi');
      }
      throw e;
    }
  }

  // Race: nhân viên được gán sau khi kiểm tra → FK Restrict (P2003) / không tồn tại (P2025).
  private async guardFk(msg: string, fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2003') throw new BadRequestException(msg);
        if (e.code === 'P2025') throw new NotFoundException('Không tìm thấy bản ghi');
      }
      throw e;
    }
  }
}
