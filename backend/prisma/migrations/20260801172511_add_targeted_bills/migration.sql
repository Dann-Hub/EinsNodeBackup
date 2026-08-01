-- AlterTable
ALTER TABLE "BillConfiguration" ADD COLUMN     "isOptional" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "_TargetedBills" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_TargetedBills_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_TargetedBills_B_index" ON "_TargetedBills"("B");

-- AddForeignKey
ALTER TABLE "_TargetedBills" ADD CONSTRAINT "_TargetedBills_A_fkey" FOREIGN KEY ("A") REFERENCES "BillConfiguration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TargetedBills" ADD CONSTRAINT "_TargetedBills_B_fkey" FOREIGN KEY ("B") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
