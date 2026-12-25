import { PrismaClient } from '@prisma/client';
import { resetDb } from './utils/reset-db';

describe('resetDb – chặn DB không phải test', () => {
  const prisma = new PrismaClient();
  afterAll(() => prisma.$disconnect());

  it('DB hiện tại là DB test thì chạy được', async () => {
    await expect(resetDb(prisma)).resolves.toBeUndefined();
  });

  it('DB tên không chứa "test" → throw và không xóa gì', async () => {
    const fake = {
      $queryRaw: jest.fn().mockResolvedValue([{ db: 'hrm' }]),
      $executeRawUnsafe: jest.fn(),
    } as unknown as PrismaClient;
    await expect(resetDb(fake)).rejects.toThrow(/không phải DB test/);
    expect(fake.$queryRaw).toHaveBeenCalledTimes(1);
    expect(fake.$executeRawUnsafe).not.toHaveBeenCalled();
  });
});
