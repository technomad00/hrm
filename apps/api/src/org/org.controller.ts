import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../auth/roles.decorator';
import {
  CreateDepartmentDto,
  CreatePositionDto,
  UpdateDepartmentDto,
  UpdatePositionDto,
} from './dto';
import { OrgService } from './org.service';

const uuid = new ParseUUIDPipe({
  exceptionFactory: () => new NotFoundException('Không tìm thấy bản ghi'),
});

// Đọc: mọi user đã đăng nhập. Ghi: chỉ ADMIN_HR.
@Controller()
export class OrgController {
  constructor(private readonly org: OrgService) {}

  @Get('departments')
  listDepartments() {
    return this.org.listDepartments();
  }

  @Roles(Role.ADMIN_HR)
  @Post('departments')
  createDepartment(@Body() dto: CreateDepartmentDto) {
    return this.org.createDepartment(dto);
  }

  @Roles(Role.ADMIN_HR)
  @Patch('departments/:id')
  updateDepartment(@Param('id', uuid) id: string, @Body() dto: UpdateDepartmentDto) {
    return this.org.updateDepartment(id, dto);
  }

  @Roles(Role.ADMIN_HR)
  @Delete('departments/:id')
  @HttpCode(204)
  deleteDepartment(@Param('id', uuid) id: string) {
    return this.org.deleteDepartment(id);
  }

  @Get('positions')
  listPositions() {
    return this.org.listPositions();
  }

  @Roles(Role.ADMIN_HR)
  @Post('positions')
  createPosition(@Body() dto: CreatePositionDto) {
    return this.org.createPosition(dto);
  }

  @Roles(Role.ADMIN_HR)
  @Patch('positions/:id')
  updatePosition(@Param('id', uuid) id: string, @Body() dto: UpdatePositionDto) {
    return this.org.updatePosition(id, dto);
  }

  @Roles(Role.ADMIN_HR)
  @Delete('positions/:id')
  @HttpCode(204)
  deletePosition(@Param('id', uuid) id: string) {
    return this.org.deletePosition(id);
  }

  // Tạm thời cho form chọn trưởng phòng; T3 sẽ thay bằng module nhân viên đầy đủ.
  @Roles(Role.ADMIN_HR)
  @Get('employees/options')
  employeeOptions() {
    return this.org.listEmployeeOptions();
  }
}
