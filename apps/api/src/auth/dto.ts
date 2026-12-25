import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email!: string;

  @IsString({ message: 'Mật khẩu không hợp lệ' })
  @MinLength(1, { message: 'Vui lòng nhập mật khẩu' })
  password!: string;
}

export class ChangePasswordDto {
  @IsString({ message: 'Mật khẩu cũ không hợp lệ' })
  @MinLength(1, { message: 'Vui lòng nhập mật khẩu cũ' })
  oldPassword!: string;

  @IsString({ message: 'Mật khẩu mới phải có ít nhất 8 ký tự' })
  @MinLength(8, { message: 'Mật khẩu mới phải có ít nhất 8 ký tự' })
  @MaxLength(72, { message: 'Mật khẩu tối đa 72 ký tự' })
  newPassword!: string;
}
