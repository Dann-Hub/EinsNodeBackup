-- DropForeignKey
ALTER TABLE "Employment" DROP CONSTRAINT "Employment_memberId_fkey";

-- DropForeignKey
ALTER TABLE "Executive" DROP CONSTRAINT "Executive_memberId_fkey";

-- CreateIndex
CREATE INDEX "Member_phone_idx" ON "Member"("phone");

-- CreateIndex
CREATE INDEX "Member_indexNumber_idx" ON "Member"("indexNumber");

-- CreateIndex
CREATE INDEX "Member_lastName_firstName_idx" ON "Member"("lastName", "firstName");

-- AddForeignKey
ALTER TABLE "Executive" ADD CONSTRAINT "Executive_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employment" ADD CONSTRAINT "Employment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
