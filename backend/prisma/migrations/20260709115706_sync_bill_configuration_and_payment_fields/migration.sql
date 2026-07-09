-- DropIndex
DROP INDEX "Member_email_key";

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "afterState" JSONB,
ADD COLUMN     "beforeState" JSONB,
ADD COLUMN     "ipAddress" TEXT,
ADD COLUMN     "userAgent" TEXT;

-- AlterTable
ALTER TABLE "Member" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "academicYear" TEXT NOT NULL,
ADD COLUMN     "transactionId" TEXT,
DROP COLUMN "paymentChannel",
ADD COLUMN     "paymentChannel" TEXT,
DROP COLUMN "paymentMethod",
ADD COLUMN     "paymentMethod" TEXT NOT NULL,
DROP COLUMN "paymentType",
ADD COLUMN     "paymentType" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "userName" TEXT;

-- DropTable
DROP TABLE "DuesConfiguration";

-- DropEnum
DROP TYPE "PaymentChannel";

-- DropEnum
DROP TYPE "PaymentMethod";

-- DropEnum
DROP TYPE "PaymentType";

-- CreateTable
CREATE TABLE "BillConfiguration" (
    "id" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "year" TEXT NOT NULL,
    "amount" DECIMAL(10,2),
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BillConfiguration_year_itemName_key" ON "BillConfiguration"("year", "itemName");

-- CreateIndex
CREATE UNIQUE INDEX "Member_userId_key" ON "Member"("userId");

