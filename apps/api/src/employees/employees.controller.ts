import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import {
  CreateEmployeeDto,
  ListEmployeesQuery,
  TerminateEmployeeDto,
  UpdateEmployeeDto,
} from './dto';
import { EmployeesService } from './employees.service';

const uuid = new ParseUUIDPipe({
  exceptionFactory: () => new NotFoundException('Không tìm thấy nhân viên'),
});

// Đọc: mọi user đăng nhập nhưng lọc phạm vi trong service. Ghi: chỉ ADMIN_HR.
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() q: ListEmployeesQuery) {
    return this.employees.list(user, q);
  }

  // Cho form chọn trưởng phòng / quản lý trực tiếp. Phải khai báo trước ':id'.
  @Roles(Role.ADMIN_HR)
  @Get('options')
  options(@Query('withoutAccount') withoutAccount?: string) {
    return this.employees.options(withoutAccount === 'true');
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.employees.get(user, id);
  }

  @Roles(Role.ADMIN_HR)
  @Post()
  create(@Body() dto: CreateEmployeeDto) {
    return this.employees.create(dto);
  }

  @Roles(Role.ADMIN_HR)
  @Patch(':id')
  update(@Param('id', uuid) id: string, @Body() dto: UpdateEmployeeDto) {
    return this.employees.update(id, dto);
  }

  @Roles(Role.ADMIN_HR)
  @Post(':id/terminate')
  @HttpCode(200)
  terminate(@Param('id', uuid) id: string, @Body() dto: TerminateEmployeeDto) {
    return this.employees.terminate(id, dto.terminationDate);
  }
}
