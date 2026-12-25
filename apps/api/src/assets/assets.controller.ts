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
import { EmployeesService } from '../employees/employees.service';
import { Roles } from '../auth/roles.decorator';
import {
  AssignAssetDto,
  ReturnAssetDto,
  CreateAssetCategoryDto,
  CreateAssetDto,
  ListAssetsQuery,
  UpdateAssetCategoryDto,
  UpdateAssetDto,
} from './dto';
import { AssetsService } from './assets.service';

const uuid = new ParseUUIDPipe({
  exceptionFactory: () => new NotFoundException('Không tìm thấy bản ghi'),
});

// Đọc: mọi user đã đăng nhập. Ghi: chỉ ADMIN_HR.
@Controller()
export class AssetsController {
  constructor(
    private readonly assets: AssetsService,
    private readonly employees: EmployeesService,
  ) {}

  // URL gốc của web để tạo QR (chưa cấu hình → web dùng origin hiện tại). Khai báo trước 'assets/:id'.
  @Get('assets/config')
  config() {
    return { publicWebUrl: (process.env.PUBLIC_WEB_URL || '').replace(/\/+$/, '') || null };
  }

  @Roles(Role.ADMIN_HR)
  @Get('asset-assignments/:id')
  assignmentDoc(@Param('id', uuid) id: string) {
    return this.assets.assignmentDoc(id);
  }

  // Phạm vi xem theo quy tắc của hồ sơ nhân viên (ADMIN_HR tất cả, MANAGER phạm vi mình, EMPLOYEE bản thân).
  @Get('employees/:id/assets')
  async heldBy(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    await this.employees.get(user, id);
    return this.assets.heldBy(id);
  }

  @Roles(Role.ADMIN_HR)
  @Get('assets/:id/assignments')
  history(@Param('id', uuid) id: string) {
    return this.assets.history(id);
  }

  @Roles(Role.ADMIN_HR)
  @Post('assets/:id/assign')
  assign(@Param('id', uuid) id: string, @Body() dto: AssignAssetDto) {
    return this.assets.assign(id, dto);
  }

  @Roles(Role.ADMIN_HR)
  @Post('assets/:id/return')
  giveBack(@Param('id', uuid) id: string, @Body() dto: ReturnAssetDto) {
    return this.assets.giveBack(id, dto);
  }

  @Get('asset-categories')
  listCategories() {
    return this.assets.listCategories();
  }

  @Roles(Role.ADMIN_HR)
  @Post('asset-categories')
  createCategory(@Body() dto: CreateAssetCategoryDto) {
    return this.assets.createCategory(dto);
  }

  @Roles(Role.ADMIN_HR)
  @Patch('asset-categories/:id')
  updateCategory(@Param('id', uuid) id: string, @Body() dto: UpdateAssetCategoryDto) {
    return this.assets.updateCategory(id, dto);
  }

  @Roles(Role.ADMIN_HR)
  @Delete('asset-categories/:id')
  @HttpCode(204)
  deleteCategory(@Param('id', uuid) id: string) {
    return this.assets.deleteCategory(id);
  }

  @Get('assets')
  list(@Query() q: ListAssetsQuery) {
    return this.assets.list(q);
  }

  @Get('assets/:id')
  get(@Param('id', uuid) id: string) {
    return this.assets.get(id);
  }

  @Roles(Role.ADMIN_HR)
  @Post('assets')
  create(@Body() dto: CreateAssetDto) {
    return this.assets.create(dto);
  }

  @Roles(Role.ADMIN_HR)
  @Patch('assets/:id')
  update(@Param('id', uuid) id: string, @Body() dto: UpdateAssetDto) {
    return this.assets.update(id, dto);
  }

  @Roles(Role.ADMIN_HR)
  @Delete('assets/:id')
  @HttpCode(204)
  remove(@Param('id', uuid) id: string) {
    return this.assets.remove(id);
  }
}
