import { Role } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export const PASSWORD_MIN = 8;
const pwMsg = `Mật khẩu phải có ít nhất ${PASSWORD_MIN} ký tự`;

export class CreateAccountDto {
  @IsUUID('all', { message: 'Nhân viên không hợp lệ' })
  employeeId!: string;

  @IsEnum(Role, { message: 'Vai trò không hợp lệ' })
  role!: Role;

  @IsString({ message: pwMsg })
  @MinLength(PASSWORD_MIN, { message: pwMsg })
  @MaxLength(72, { message: 'Mật khẩu tối đa 72 ký tự' })
  password!: string;
}

export class UpdateAccountDto {
  @IsOptional()
  @IsEnum(Role, { message: 'Vai trò không hợp lệ' })
  role?: Role;

  @IsOptional()
  @IsBoolean({ message: 'Trạng thái không hợp lệ' })
  isActive?: boolean;
}

export class ResetPasswordDto {
  @IsString({ message: pwMsg })
  @MinLength(PASSWORD_MIN, { message: pwMsg })
  @MaxLength(72, { message: 'Mật khẩu tối đa 72 ký tự' })
  newPassword!: string;
}

export class ListAccountsQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Nhân viên không hợp lệ' })
  employeeId?: string;
}
