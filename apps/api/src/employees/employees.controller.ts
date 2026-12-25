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
  Res,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import {
  CreateEmployeeDto,
  ListEmployeesQuery,
  TerminateEmployeeDto,
  UpdateEmployeeDto,
} from './dto';
import { EmployeesExcelService } from './excel.service';
import { EmployeesService } from './employees.service';

const uuid = new ParseUUIDPipe({
  exceptionFactory: () => new NotFoundException('Không tìm thấy nhân viên'),
});

// Đọc: mọi user đăng nhập nhưng lọc phạm vi trong service. Ghi: chỉ ADMIN_HR.
@Controller('employees')
export class EmployeesController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly excel: EmployeesExcelService,
  ) {}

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

  @Roles(Role.ADMIN_HR)
  @Get('import-template')
  async importTemplate(@Res() res: Response) {
    this.sendXlsx(res, await this.excel.template(), 'mau-nhap-nhan-vien.xlsx');
  }

  // Xuất theo đúng bộ lọc của danh sách (q, departmentId, status), không phân trang.
  @Roles(Role.ADMIN_HR)
  @Get('export')
  async export(@Query() q: ListEmployeesQuery, @Res() res: Response) {
    this.sendXlsx(res, await this.excel.export(q), 'danh-sach-nhan-vien.xlsx');
  }

  @Roles(Role.ADMIN_HR)
  @Post('import')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  import(@UploadedFile() file?: { buffer: Buffer }) {
    if (!file) throw new BadRequestException('Chưa chọn file Excel (trường "file")');
    return this.excel.import(file.buffer);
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

  private sendXlsx(res: Response, buf: Buffer, name: string) {
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name}"`,
    });
    res.send(buf);
  }
}
