import { EmployeeStatus, EmploymentType, Gender } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
// Chuỗi rỗng → null (để xóa trường tùy chọn).
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MSG = 'Ngày phải có dạng YYYY-MM-DD';

export class CreateEmployeeDto {
  @Transform(trim)
  @IsString({ message: 'Mã nhân viên phải là chuỗi' })
  @MinLength(1, { message: 'Mã nhân viên không được để trống' })
  @MaxLength(30, { message: 'Mã nhân viên tối đa 30 ký tự' })
  employeeCode!: string;

  @Transform(trim)
  @IsString({ message: 'Họ tên phải là chuỗi' })
  @MinLength(1, { message: 'Họ tên không được để trống' })
  @MaxLength(100, { message: 'Họ tên tối đa 100 ký tự' })
  fullName!: string;

  @Transform(emptyToNull)
  @IsOptional()
  @Matches(DATE_RE, { message: DATE_MSG })
  dateOfBirth?: string | null;

  @Transform(emptyToNull)
  @IsOptional()
  @IsEnum(Gender, { message: 'Giới tính không hợp lệ' })
  gender?: Gender | null;

  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'CCCD tối đa 20 ký tự' })
  nationalId?: string | null;

  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'Số điện thoại tối đa 20 ký tự' })
  phone?: string | null;

  @Transform(emptyToNull)
  @IsOptional()
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(200)
  email?: string | null;

  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'Địa chỉ tối đa 300 ký tự' })
  address?: string | null;

  @Transform(emptyToNull)
  @IsOptional()
  @IsUUID('all', { message: 'Phòng ban không hợp lệ' })
  departmentId?: string | null;

  @Transform(emptyToNull)
  @IsOptional()
  @IsUUID('all', { message: 'Chức danh không hợp lệ' })
  positionId?: string | null;

  @Transform(emptyToNull)
  @IsOptional()
  @IsUUID('all', { message: 'Quản lý trực tiếp không hợp lệ' })
  managerId?: string | null;

  @Transform(emptyToNull)
  @IsOptional()
  @Matches(DATE_RE, { message: DATE_MSG })
  startDate?: string | null;

  @IsOptional()
  @IsEnum(EmploymentType, { message: 'Loại hình không hợp lệ' })
  employmentType?: EmploymentType;

  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'Tài khoản ngân hàng tối đa 100 ký tự' })
  bankAccount?: string | null;

  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'Ghi chú tối đa 1000 ký tự' })
  note?: string | null;
}

export class UpdateEmployeeDto extends CreateEmployeeDto {
  // Không dùng @IsOptional (bỏ qua cả null → Prisma lỗi 500 trên cột NOT NULL).
  @Transform(trim)
  @ValidateIf((_, v) => v !== undefined)
  @IsString({ message: 'Mã nhân viên phải là chuỗi' })
  @MinLength(1, { message: 'Mã nhân viên không được để trống' })
  @MaxLength(30, { message: 'Mã nhân viên tối đa 30 ký tự' })
  declare employeeCode: string;

  @Transform(trim)
  @ValidateIf((_, v) => v !== undefined)
  @IsString({ message: 'Họ tên phải là chuỗi' })
  @MinLength(1, { message: 'Họ tên không được để trống' })
  @MaxLength(100, { message: 'Họ tên tối đa 100 ký tự' })
  declare fullName: string;

  @ValidateIf((_, v) => v !== undefined)
  @IsEnum(EmploymentType, { message: 'Loại hình không hợp lệ' })
  declare employmentType: EmploymentType;
}

export class TerminateEmployeeDto {
  @Matches(DATE_RE, { message: DATE_MSG })
  terminationDate!: string;
}

export class ListEmployeesQuery {
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Phòng ban không hợp lệ' })
  departmentId?: string;

  @IsOptional()
  @IsEnum(EmployeeStatus, { message: 'Trạng thái không hợp lệ' })
  status?: EmployeeStatus;

  @Type(() => Number)
  @IsOptional()
  @IsInt({ message: 'page không hợp lệ' })
  @Min(1, { message: 'page không hợp lệ' })
  page: number = 1;

  @Type(() => Number)
  @IsOptional()
  @IsInt({ message: 'pageSize không hợp lệ' })
  @Min(1, { message: 'pageSize không hợp lệ' })
  @Max(100, { message: 'pageSize tối đa 100' })
  pageSize: number = 20;
}
