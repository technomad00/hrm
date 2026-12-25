import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
// Chuỗi rỗng → null (để xóa trường tùy chọn).
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

export class CreatePositionDto {
  @Transform(trim)
  @IsString({ message: 'Tên phải là chuỗi' })
  @MinLength(1, { message: 'Tên không được để trống' })
  @MaxLength(100, { message: 'Tên tối đa 100 ký tự' })
  name!: string;

  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Mô tả tối đa 500 ký tự' })
  description?: string | null;
}

export class UpdatePositionDto {
  @Transform(trim)
  // Không dùng @IsOptional: nó bỏ qua cả null → Prisma lỗi 500 (cột NOT NULL).
  @ValidateIf((_, v) => v !== undefined)
  @IsString({ message: 'Tên phải là chuỗi' })
  @MinLength(1, { message: 'Tên không được để trống' })
  @MaxLength(100, { message: 'Tên tối đa 100 ký tự' })
  name?: string;

  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Mô tả tối đa 500 ký tự' })
  description?: string | null;
}

export class CreateDepartmentDto extends CreatePositionDto {
  @Transform(({ value }) => (value === '' ? null : value))
  @IsOptional()
  @IsUUID('all', { message: 'Trưởng phòng không hợp lệ' })
  headId?: string | null;
}

export class UpdateDepartmentDto extends UpdatePositionDto {
  @Transform(({ value }) => (value === '' ? null : value))
  @IsOptional()
  @IsUUID('all', { message: 'Trưởng phòng không hợp lệ' })
  headId?: string | null;
}
