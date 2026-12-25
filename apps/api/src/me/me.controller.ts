import { Body, Controller, Get, Patch } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { UpdateMyProfileDto } from './dto';
import { MeService } from './me.service';

// Mọi vai trò đã đăng nhập; chỉ thao tác trên hồ sơ của chính mình.
@Controller('me')
export class MeController {
  constructor(private readonly me: MeService) {}

  @Get()
  overview(@CurrentUser() user: AuthUser) {
    return this.me.overview(user);
  }

  @Patch('profile')
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateMyProfileDto) {
    return this.me.updateProfile(user, dto);
  }
}
