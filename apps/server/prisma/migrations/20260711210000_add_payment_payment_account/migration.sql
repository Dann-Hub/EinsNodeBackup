-- Payment.paymentAccountId reached the dev database via ad-hoc DDL when the
-- column was introduced; this migration backfills the DDL into the migration
-- history so migration-managed databases get it too.

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "paymentAccountId" TEXT;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_paymentAccountId_fkey" FOREIGN KEY ("paymentAccountId") REFERENCES "PaymentAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
