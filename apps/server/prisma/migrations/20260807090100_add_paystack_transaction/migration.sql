-- CreateTable
CREATE TABLE "PaystackTransaction" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT,
    "reference" TEXT NOT NULL,
    "paystackTxId" TEXT,
    "status" TEXT NOT NULL,
    "gatewayResponse" TEXT,
    "channel" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'GHS',
    "amountPaid" INTEGER NOT NULL,
    "fees" INTEGER,
    "paidAt" TIMESTAMP(3),
    "rawPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaystackTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaystackTransaction_paymentId_key" ON "PaystackTransaction"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "PaystackTransaction_reference_key" ON "PaystackTransaction"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "PaystackTransaction_paystackTxId_key" ON "PaystackTransaction"("paystackTxId");

-- CreateIndex
CREATE INDEX "PaystackTransaction_reference_idx" ON "PaystackTransaction"("reference");

-- CreateIndex
CREATE INDEX "PaystackTransaction_status_idx" ON "PaystackTransaction"("status");

-- AddForeignKey
ALTER TABLE "PaystackTransaction" ADD CONSTRAINT "PaystackTransaction_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
