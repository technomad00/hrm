-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('NAM', 'NU', 'KHAC');
CREATE TYPE "EmploymentType" AS ENUM ('CHINH_THUC', 'THU_VIEC', 'CTV', 'THUC_TAP');
CREATE TYPE "EmployeeStatus" AS ENUM ('DANG_LAM', 'DA_NGHI');

-- AlterTable
ALTER TABLE "Employee"
  ADD COLUMN "dateOfBirth" DATE,
  ADD COLUMN "gender" "Gender",
  ADD COLUMN "nationalId" TEXT,
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "email" TEXT,
  ADD COLUMN "address" TEXT,
  ADD COLUMN "employmentType" "EmploymentType" NOT NULL DEFAULT 'CHINH_THUC',
  ADD COLUMN "status" "EmployeeStatus" NOT NULL DEFAULT 'DANG_LAM',
  ADD COLUMN "startDate" DATE,
  ADD COLUMN "terminationDate" DATE,
  ADD COLUMN "bankAccount" TEXT,
  ADD COLUMN "note" TEXT;

ALTER TABLE "User" ADD COLUMN "employeeId" TEXT;

-- CreateIndex
CREATE INDEX "Employee_status_idx" ON "Employee"("status");
CREATE UNIQUE INDEX "User_employeeId_key" ON "User"("employeeId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
