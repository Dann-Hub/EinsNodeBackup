-- CreateEnum
CREATE TYPE "BillType" AS ENUM ('GLOBAL', 'SELECTIVE');

-- AlterTable
ALTER TABLE "BillConfiguration" ADD COLUMN     "type" "BillType" NOT NULL DEFAULT 'GLOBAL';
