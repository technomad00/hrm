import { AssetStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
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
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

export class CreateAssetCategoryDto {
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

export class UpdateAssetCategoryDto {
  @Transform(trim)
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

const optStr = (label: string, max: number) => [
  Transform(emptyToNull),
  IsOptional(),
  IsString({ message: `${label} phải là chuỗi` }),
  MaxLength(max, { message: `${label} tối đa ${max} ký tự` }),
];
function apply(...decorators: (PropertyDecorator | unknown)[][]) {
  return (t: object, k: string | symbol) =>
    decorators.flat().forEach((d) => (d as PropertyDecorator)(t, k));
}

const DATE_MSG = (l: string) => `${l} không hợp lệ (định dạng YYYY-MM-DD)`;
const dateOnly = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().slice(0, 10) || null : value;

// Ở T8 không cho đặt tay IN_USE (chỉ qua cấp phát ở T9).
export const MANUAL_STATUSES = [
  AssetStatus.IN_STOCK,
  AssetStatus.REPAIRING,
  AssetStatus.BROKEN,
  AssetStatus.DISPOSED,
  AssetStatus.LOST,
];

class AssetFields {
  @apply(optStr('Hãng', 100))
  brand?: string | null;

  @apply(optStr('Model', 100))
  model?: string | null;

  @apply(optStr('Số serial', 100))
  serial?: string | null;

  @apply(optStr('Cấu hình/ghi chú', 2000))
  specs?: string | null;

  @apply(optStr('Nhà cung cấp', 200))
  supplier?: string | null;

  @Transform(dateOnly)
  @IsOptional()
  @IsDateString({ strict: true }, { message: DATE_MSG('Ngày mua') })
  purchaseDate?: string | null;

  @Transform(dateOnly)
  @IsOptional()
  @IsDateString({ strict: true }, { message: DATE_MSG('Hạn bảo hành') })
  warrantyUntil?: string | null;

  @Transform(({ value }) => (value === '' ? null : value))
  @IsOptional()
  @IsInt({ message: 'Giá mua phải là số nguyên (VND)' })
  @Min(0, { message: 'Giá mua không được âm' })
  @Max(999_999_999_999, { message: 'Giá mua quá lớn' })
  purchasePrice?: number | null;
}

const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/;
const STATUS_MSG = 'Trạng thái không hợp lệ (không được đặt tay "Đang sử dụng", dùng cấp phát)';

export class CreateAssetDto extends AssetFields {
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(CODE_RE, { message: 'Mã tài sản chỉ gồm chữ, số, . _ - (tối đa 30 ký tự)' })
  code?: string | null;

  @Transform(trim)
  @IsString({ message: 'Tên phải là chuỗi' })
  @MinLength(1, { message: 'Tên không được để trống' })
  @MaxLength(200, { message: 'Tên tối đa 200 ký tự' })
  name!: string;

  @IsUUID('all', { message: 'Loại tài sản không hợp lệ' })
  categoryId!: string;

  @ValidateIf((_, v) => v !== undefined)
  @IsIn(MANUAL_STATUSES, { message: STATUS_MSG })
  status?: AssetStatus;
}

export class UpdateAssetDto extends AssetFields {
  @Transform(trim)
  @ValidateIf((_, v) => v !== undefined)
  @Matches(CODE_RE, { message: 'Mã tài sản chỉ gồm chữ, số, . _ - (tối đa 30 ký tự)' })
  code?: string;

  @Transform(trim)
  @ValidateIf((_, v) => v !== undefined)
  @IsString({ message: 'Tên phải là chuỗi' })
  @MinLength(1, { message: 'Tên không được để trống' })
  @MaxLength(200, { message: 'Tên tối đa 200 ký tự' })
  name?: string;

  @ValidateIf((_, v) => v !== undefined)
  @IsUUID('all', { message: 'Loại tài sản không hợp lệ' })
  categoryId?: string;

  // IN_USE chỉ được giữ nguyên nếu tài sản đang IN_USE (service kiểm tra).
  @ValidateIf((_, v) => v !== undefined)
  @IsEnum(AssetStatus, { message: 'Trạng thái không hợp lệ' })
  status?: AssetStatus;
}

export class ListAssetsQuery {
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @Transform(emptyToNull)
  @IsOptional()
  @IsUUID('all', { message: 'Loại tài sản không hợp lệ' })
  categoryId?: string;

  @Transform(emptyToNull)
  @IsOptional()
  @IsEnum(AssetStatus, { message: 'Trạng thái không hợp lệ' })
  status?: AssetStatus;

  @Transform(emptyToNull)
  @IsOptional()
  @IsUUID('all', { message: 'Người giữ không hợp lệ' })
  holderId?: string;

  @Transform(({ value }) => value === 'true' || value === '1' || value === true)
  @IsOptional()
  expiringSoon?: boolean;
}

const optText = (label: string, max: number) => [
  Transform(emptyToNull),
  IsOptional(),
  IsString({ message: `${label} phải là chuỗi` }),
  MaxLength(max, { message: `${label} tối đa ${max} ký tự` }),
];

export class AssignAssetDto {
  @IsUUID('all', { message: 'Nhân viên không hợp lệ' })
  employeeId!: string;

  @apply(optText('Tình trạng khi cấp', 500))
  conditionOnAssign?: string | null;

  @apply(optText('Ghi chú', 500))
  note?: string | null;
}

export const RETURN_STATUSES = [
  AssetStatus.IN_STOCK,
  AssetStatus.REPAIRING,
  AssetStatus.BROKEN,
  AssetStatus.LOST,
  AssetStatus.DISPOSED,
] as const;

export class ReturnAssetDto {
  @IsIn(RETURN_STATUSES, { message: 'Trạng thái sau thu hồi không hợp lệ' })
  newStatus!: (typeof RETURN_STATUSES)[number];

  @apply(optText('Tình trạng khi trả', 500))
  conditionOnReturn?: string | null;

  @apply(optText('Ghi chú', 500))
  returnNote?: string | null;
}
