-- AlterTable
ALTER TABLE "BillConfiguration" ADD COLUMN     "levels" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "paymentAccountId" TEXT;

-- AddForeignKey
ALTER TABLE "BillConfiguration" ADD CONSTRAINT "BillConfiguration_paymentAccountId_fkey" FOREIGN KEY ("paymentAccountId") REFERENCES "PaymentAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
