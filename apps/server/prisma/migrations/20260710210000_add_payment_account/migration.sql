-- CreateTable
CREATE TABLE "PaymentAccount" (
    "id" TEXT NOT NULL,
    "subaccountCode" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "description" TEXT,
    "settlementBank" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "percentageCharge" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'GHS',
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "paystackId" INTEGER,
    "bankId" INTEGER,
    "domain" TEXT,
    "product" TEXT,
    "integrationId" INTEGER,
    "settlementSchedule" TEXT,
    "managedByIntegration" INTEGER,
    "migrated" BOOLEAN,
    "metadata" JSONB,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAccount_subaccountCode_key" ON "PaymentAccount"("subaccountCode");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAccount_settlementBank_accountNumber_currency_key" ON "PaymentAccount"("settlementBank", "accountNumber", "currency");

-- AddForeignKey
ALTER TABLE "PaymentAccount" ADD CONSTRAINT "PaymentAccount_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

