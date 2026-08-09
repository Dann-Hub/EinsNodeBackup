-- CreateTable
CREATE TABLE "BillSplitAccount" (
    "id" TEXT NOT NULL,
    "billConfigurationId" TEXT NOT NULL,
    "paymentAccountId" TEXT NOT NULL,
    "sharePercent" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillSplitAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BillSplitAccount_billConfigurationId_paymentAccountId_key" ON "BillSplitAccount"("billConfigurationId", "paymentAccountId");

-- AddForeignKey
ALTER TABLE "BillSplitAccount" ADD CONSTRAINT "BillSplitAccount_billConfigurationId_fkey" FOREIGN KEY ("billConfigurationId") REFERENCES "BillConfiguration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillSplitAccount" ADD CONSTRAINT "BillSplitAccount_paymentAccountId_fkey" FOREIGN KEY ("paymentAccountId") REFERENCES "PaymentAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
