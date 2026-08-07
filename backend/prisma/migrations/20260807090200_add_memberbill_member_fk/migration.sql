-- AddForeignKey
-- schema.prisma has always declared MemberBill.member with onDelete: Cascade,
-- but 20260802193421_add_memberbill only emitted the billConfigurationId key,
-- so memberId was an unconstrained text column: assignments could reference a
-- member that never existed, and deleting a member left the row behind.
-- Any such orphans have to go before the constraint can be validated.
DELETE FROM "MemberBill"
WHERE "memberId" NOT IN (SELECT "id" FROM "Member");

ALTER TABLE "MemberBill" ADD CONSTRAINT "MemberBill_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
