import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

// Chuỗi rỗng → null (xóa giá trị).
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

// Chỉ nhận 2 trường này; trường khác (phòng ban, lương...) bị ValidationPipe whitelist bỏ qua.
export class UpdateMyProfileDto {
  @Transform(emptyToNull)
  @IsOptional()
  @IsString({ message: 'Số điện thoại phải là chuỗi' })
  @MaxLength(20, { message: 'Số điện thoại tối đa 20 ký tự' })
  phone?: string | null;

  @Transform(emptyToNull)
  @IsOptional()
  @IsString({ message: 'Địa chỉ phải là chuỗi' })
  @MaxLength(300, { message: 'Địa chỉ tối đa 300 ký tự' })
  address?: string | null;
}
