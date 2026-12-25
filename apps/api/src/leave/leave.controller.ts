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
  Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import {
  CreateLeaveRequestDto,
  CreateLeaveTypeDto,
  DateQuery,
  DecisionDto,
  LeaveRangeDto,
  UpdateBalanceDto,
  UpdateLeaveTypeDto,
  YearQuery,
} from './dto';
import { LeaveService } from './leave.service';

const uuid = (what: string) =>
  new ParseUUIDPipe({ exceptionFactory: () => new NotFoundException(`Không tìm thấy ${what}`) });

@Controller('leave-types')
export class LeaveTypesController {
  constructor(private readonly leave: LeaveService) {}

  @Get()
  list() {
    return this.leave.listTypes();
  }

  @Roles(Role.ADMIN_HR)
  @Post()
  create(@Body() dto: CreateLeaveTypeDto) {
    return this.leave.createType(dto);
  }

  @Roles(Role.ADMIN_HR)
  @Patch(':id')
  update(@Param('id', uuid('loại nghỉ')) id: string, @Body() dto: UpdateLeaveTypeDto) {
    return this.leave.updateType(id, dto);
  }

  @Roles(Role.ADMIN_HR)
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', uuid('loại nghỉ')) id: string) {
    await this.leave.deleteType(id);
  }
}

@Controller('leave-balances')
export class LeaveBalancesController {
  constructor(private readonly leave: LeaveService) {}

  // Tự phục vụ (dùng lại ở T10).
  @Get('me')
  me(@CurrentUser() user: AuthUser, @Query() q: YearQuery) {
    return this.leave.myBalance(user, q.year);
  }

  @Roles(Role.ADMIN_HR)
  @Get()
  list(@Query() q: YearQuery) {
    return this.leave.listBalances(q.year);
  }

  // ADMIN_HR xem mọi người; người khác chỉ trong phạm vi xem hồ sơ (ngoài phạm vi → 404).
  @Get('employee/:id')
  forEmployee(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid('nhân viên')) id: string,
    @Query() q: YearQuery,
  ) {
    return this.leave.employeeBalance(user, id, q.year);
  }

  @Roles(Role.ADMIN_HR)
  @Patch('employee/:id')
  set(@Param('id', uuid('nhân viên')) id: string, @Body() dto: UpdateBalanceDto) {
    return this.leave.setTotal(id, dto.year, dto.totalDays);
  }
}

@Controller('leave-requests')
export class LeaveRequestsController {
  constructor(private readonly leave: LeaveService) {}

  @Get('mine')
  mine(@CurrentUser() user: AuthUser, @Query() q: YearQuery) {
    return this.leave.mine(user, q.year);
  }

  // Đơn chờ tôi duyệt (ADMIN_HR: tất cả đơn PENDING). Người không có ai để duyệt nhận danh sách rỗng.
  @Get('pending')
  pending(@CurrentUser() user: AuthUser) {
    return this.leave.pending(user);
  }

  // Ai nghỉ hôm nay: ADMIN_HR tất cả, MANAGER trong phạm vi; EMPLOYEE bị chặn.
  @Roles(Role.ADMIN_HR, Role.MANAGER)
  @Get('today')
  today(@CurrentUser() user: AuthUser, @Query() q: DateQuery) {
    return this.leave.today(user, q.date);
  }

  @Post(':id/approve')
  @HttpCode(200)
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid('đơn nghỉ')) id: string,
    @Body() dto: DecisionDto,
  ) {
    return this.leave.approve(user, id, dto);
  }

  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid('đơn nghỉ')) id: string,
    @Body() dto: DecisionDto,
  ) {
    return this.leave.reject(user, id, dto);
  }

  @Post('preview')
  @HttpCode(200)
  preview(@CurrentUser() user: AuthUser, @Body() dto: LeaveRangeDto) {
    return this.leave.preview(user, dto);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLeaveRequestDto) {
    return this.leave.create(user, dto);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() user: AuthUser, @Param('id', uuid('đơn nghỉ')) id: string) {
    return this.leave.cancel(user, id);
  }
}
