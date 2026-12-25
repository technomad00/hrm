import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AssetStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateAssetCategoryDto,
  CreateAssetDto,
  ListAssetsQuery,
  UpdateAssetCategoryDto,
  UpdateAssetDto,
} from './dto';

export const EXPIRING_DAYS = 30;
const TZ = 'Asia/Ho_Chi_Minh';
const DAY_MS = 86_400_000;

// Ngày hôm nay theo múi giờ VN, dạng 00:00 UTC (khớp cột DATE của Prisma).
export function todayVN(now = new Date()): Date {
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${ymd}T00:00:00.000Z`);
}

const toDate = (v?: string | null) => (v ? new Date(`${v}T00:00:00.000Z`) : v);

const assetInclude = {
  category: { select: { id: true, name: true } },
  currentHolder: { select: { id: true, employeeCode: true, fullName: true } },
} satisfies Prisma.AssetInclude;

type AssetRow = Prisma.AssetGetPayload<{ include: typeof assetInclude }>;

function present(a: AssetRow, today: Date) {
  let warrantyDaysLeft: number | null = null;
  if (a.warrantyUntil) {
    warrantyDaysLeft = Math.round((a.warrantyUntil.getTime() - today.getTime()) / DAY_MS);
  }
  return {
    ...a,
    purchasePrice: a.purchasePrice === null ? null : Number(a.purchasePrice),
    warrantyDaysLeft,
    // Sắp hết bảo hành: 0 ≤ (hạn BH − hôm nay) ≤ 30 ngày, tính lúc truy vấn.
    warrantyExpiringSoon:
      warrantyDaysLeft !== null && warrantyDaysLeft >= 0 && warrantyDaysLeft <= EXPIRING_DAYS,
  };
}

@Injectable()
export class AssetsService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- Loại tài sản ----
  listCategories() {
    return this.prisma.assetCategory.findMany({
      include: { _count: { select: { assets: true } } },
      orderBy: { name: 'asc' },
    });
  }

  createCategory(dto: CreateAssetCategoryDto) {
    return this.guard('Tên loại tài sản đã tồn tại', () =>
      this.prisma.assetCategory.create({ data: dto }),
    );
  }

  updateCategory(id: string, dto: UpdateAssetCategoryDto) {
    return this.guard('Tên loại tài sản đã tồn tại', () =>
      this.prisma.assetCategory.update({ where: { id }, data: dto }),
    );
  }

  async deleteCategory(id: string) {
    const c = await this.prisma.assetCategory.findUnique({
      where: { id },
      include: { _count: { select: { assets: true } } },
    });
    if (!c) throw new NotFoundException('Không tìm thấy loại tài sản');
    if (c._count.assets > 0) {
      throw new BadRequestException(
        `Không thể xóa loại "${c.name}" vì còn ${c._count.assets} tài sản thuộc loại này`,
      );
    }
    await this.guard('Không thể xóa loại tài sản đang được sử dụng', () =>
      this.prisma.assetCategory.delete({ where: { id } }),
    );
  }

  // ---- Tài sản ----
  async list(q: ListAssetsQuery) {
    const today = todayVN();
    const where: Prisma.AssetWhereInput = {};
    if (q.categoryId) where.categoryId = q.categoryId;
    if (q.status) where.status = q.status;
    if (q.holderId) where.currentHolderId = q.holderId;
    if (q.expiringSoon) {
      where.warrantyUntil = {
        gte: today,
        lte: new Date(today.getTime() + EXPIRING_DAYS * DAY_MS),
      };
    }
    if (q.q) {
      const c = { contains: q.q, mode: 'insensitive' as const };
      where.OR = [{ code: c }, { serial: c }, { name: c }];
    }
    const rows = await this.prisma.asset.findMany({
      where,
      include: assetInclude,
      orderBy: { code: 'asc' },
    });
    return rows.map((a) => present(a, today));
  }

  async get(id: string) {
    const a = await this.prisma.asset.findUnique({ where: { id }, include: assetInclude });
    if (!a) throw new NotFoundException('Không tìm thấy tài sản');
    return present(a, todayVN());
  }

  async create(dto: CreateAssetDto) {
    await this.assertCategory(dto.categoryId);
    const { code, purchaseDate, warrantyUntil, ...rest } = dto;
    const data = {
      ...rest,
      purchaseDate: toDate(purchaseDate),
      warrantyUntil: toDate(warrantyUntil),
    };
    if (code) {
      const a = await this.guardCode(() =>
        this.prisma.asset.create({ data: { ...data, code }, include: assetInclude }),
      );
      return present(a, todayVN());
    }
    // Mã tự sinh: bỏ qua mã đã bị đặt tay trùng với sequence.
    for (let i = 0; i < 50; i++) {
      const next = await this.nextSequenceCode();
      try {
        const a = await this.prisma.asset.create({
          data: { ...data, code: next },
          include: assetInclude,
        });
        return present(a, todayVN());
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
        // P2002 do trùng mã → thử số kế tiếp (serial không unique nên chỉ có thể là code).
      }
    }
    throw new BadRequestException('Không sinh được mã tài sản, vui lòng nhập mã thủ công');
  }

  async update(id: string, dto: UpdateAssetDto) {
    const cur = await this.prisma.asset.findUnique({ where: { id } });
    if (!cur) throw new NotFoundException('Không tìm thấy tài sản');
    if (dto.categoryId) await this.assertCategory(dto.categoryId);
    if (dto.status === AssetStatus.IN_USE && cur.status !== AssetStatus.IN_USE) {
      throw new BadRequestException(
        'Không thể đặt tay trạng thái "Đang sử dụng"; hãy dùng chức năng cấp phát',
      );
    }
    const { purchaseDate, warrantyUntil, ...rest } = dto;
    const data: Prisma.AssetUncheckedUpdateInput = { ...rest };
    if (purchaseDate !== undefined) data.purchaseDate = toDate(purchaseDate);
    if (warrantyUntil !== undefined) data.warrantyUntil = toDate(warrantyUntil);
    // Rời trạng thái IN_USE thì không còn người giữ.
    if (dto.status && dto.status !== AssetStatus.IN_USE && cur.status === AssetStatus.IN_USE) {
      data.currentHolderId = null;
    }
    const a = await this.guardCode(() =>
      this.prisma.asset.update({ where: { id }, data, include: assetInclude }),
    );
    return present(a, todayVN());
  }

  async remove(id: string) {
    await this.guard('Không thể xóa tài sản', () => this.prisma.asset.delete({ where: { id } }));
  }

  // ---- helpers ----
  private async nextSequenceCode() {
    const [{ n }] = await this.prisma.$queryRaw<
      { n: bigint }[]
    >`SELECT nextval('asset_code_seq') AS n`;
    return `TS-${String(n).padStart(4, '0')}`;
  }

  private async assertCategory(id: string) {
    const c = await this.prisma.assetCategory.findUnique({ where: { id }, select: { id: true } });
    if (!c) throw new BadRequestException('Loại tài sản không tồn tại');
  }

  private guardCode<T>(fn: () => Promise<T>) {
    return this.guard('Mã tài sản đã tồn tại', fn, 400);
  }

  private async guard<T>(msg: string, fn: () => Promise<T>, dupStatus = 409): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2002') {
          if (dupStatus === 400) throw new BadRequestException(msg);
          throw new ConflictException(msg);
        }
        if (e.code === 'P2025') throw new NotFoundException('Không tìm thấy bản ghi');
        if (e.code === 'P2003') throw new BadRequestException(msg);
      }
      throw e;
    }
  }
}
