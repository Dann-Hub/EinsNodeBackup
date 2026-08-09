-- CreateEnum
CREATE TYPE "FeeBearer" AS ENUM ('ASSOCIATION', 'MEMBER');

-- AlterTable
ALTER TABLE "BillConfiguration" ADD COLUMN "feeBearer" "FeeBearer" NOT NULL DEFAULT 'ASSOCIATION';
