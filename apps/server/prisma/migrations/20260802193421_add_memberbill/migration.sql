-- CreateTable
CREATE TABLE "MemberBill" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "billConfigurationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MemberBill_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MemberBill_memberId_billConfigurationId_key" ON "MemberBill"("memberId", "billConfigurationId");

-- AddForeignKey
ALTER TABLE "MemberBill" ADD CONSTRAINT "MemberBill_billConfigurationId_fkey" FOREIGN KEY ("billConfigurationId") REFERENCES "BillConfiguration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
