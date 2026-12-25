import { HalfDay } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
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
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateLeaveTypeDto {
  @Transform(trim)
  @IsString({ message: 'Tên loại nghỉ phải là chuỗi' })
  @MinLength(1, { message: 'Tên loại nghỉ không được để trống' })
  @MaxLength(100, { message: 'Tên loại nghỉ tối đa 100 ký tự' })
  name!: string;

  @IsBoolean({ message: 'deductsBalance phải là true/false' })
  deductsBalance!: boolean;
}

export class UpdateLeaveTypeDto {
  @Transform(trim)
  @ValidateIf((_, v) => v !== undefined)
  @IsString({ message: 'Tên loại nghỉ phải là chuỗi' })
  @MinLength(1, { message: 'Tên loại nghỉ không được để trống' })
  @MaxLength(100, { message: 'Tên loại nghỉ tối đa 100 ký tự' })
  name?: string;

  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean({ message: 'deductsBalance phải là true/false' })
  deductsBalance?: boolean;
}

export class YearQuery {
  @Type(() => Number)
  @IsOptional()
  @IsInt({ message: 'Năm không hợp lệ' })
  @Min(2000, { message: 'Năm không hợp lệ' })
  @Max(2100, { message: 'Năm không hợp lệ' })
  year?: number;
}

export class UpdateBalanceDto {
  @IsInt({ message: 'Năm không hợp lệ' })
  @Min(2000, { message: 'Năm không hợp lệ' })
  @Max(2100, { message: 'Năm không hợp lệ' })
  year!: number;

  @IsNumber(
    { maxDecimalPlaces: 1 },
    { message: 'Số ngày phép không hợp lệ (tối đa 1 chữ số thập phân)' },
  )
  @Min(0, { message: 'Số ngày phép không được âm' })
  @Max(366, { message: 'Số ngày phép tối đa 366' })
  totalDays!: number;
}

export class LeaveRangeDto {
  @Matches(DATE_RE, { message: 'Ngày bắt đầu phải có dạng YYYY-MM-DD' })
  fromDate!: string;

  @Matches(DATE_RE, { message: 'Ngày kết thúc phải có dạng YYYY-MM-DD' })
  toDate!: string;

  @IsOptional()
  @IsEnum(HalfDay, { message: 'Nửa ngày không hợp lệ' })
  halfDay: HalfDay = HalfDay.NONE;

  @IsUUID('all', { message: 'Loại nghỉ không hợp lệ' })
  typeId!: string;
}

export class CreateLeaveRequestDto extends LeaveRangeDto {
  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Lý do tối đa 500 ký tự' })
  reason?: string | null;
}

export class DecisionDto {
  @Transform(emptyToNull)
  @IsOptional()
  @IsString({ message: 'Ghi chú phải là chuỗi' })
  @MaxLength(500, { message: 'Ghi chú tối đa 500 ký tự' })
  note?: string | null;
}

export class DateQuery {
  @IsOptional()
  @Matches(DATE_RE, { message: 'Ngày phải có dạng YYYY-MM-DD' })
  date?: string;
}
