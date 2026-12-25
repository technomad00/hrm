-- CreateTable
CREATE TABLE "AssetAssignment" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "conditionOnAssign" TEXT,
    "note" TEXT,
    "returnedAt" TIMESTAMP(3),
    "conditionOnReturn" TEXT,
    "returnNote" TEXT,
    "statusOnReturn" "AssetStatus",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssetAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AssetAssignment_assetId_assignedAt_idx" ON "AssetAssignment"("assetId", "assignedAt");

-- CreateIndex
CREATE INDEX "AssetAssignment_employeeId_idx" ON "AssetAssignment"("employeeId");

-- Mỗi tài sản chỉ có tối đa 1 bản ghi đang giữ
CREATE UNIQUE INDEX "AssetAssignment_open_asset_key" ON "AssetAssignment"("assetId") WHERE "returnedAt" IS NULL;

-- AddForeignKey
ALTER TABLE "AssetAssignment" ADD CONSTRAINT "AssetAssignment_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetAssignment" ADD CONSTRAINT "AssetAssignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Bổ sung bản ghi cho tài sản đang IN_USE từ trước T9 (dữ liệu T8)
INSERT INTO "AssetAssignment" ("id", "assetId", "employeeId", "assignedAt")
SELECT gen_random_uuid()::text, a."id", a."currentHolderId", a."updatedAt"
FROM "Asset" a
WHERE a."status" = 'IN_USE' AND a."currentHolderId" IS NOT NULL;
