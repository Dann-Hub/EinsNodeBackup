/*
  Warnings:

  - The values [ALUMNI,INACTIVE] on the enum `MembershipStatus` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
ALTER TYPE "MemberCategory" ADD VALUE 'ALUMNI';

-- AlterEnum
BEGIN;
CREATE TYPE "MembershipStatus_new" AS ENUM ('ACTIVE', 'GRADUATE', 'SUSPENDED', 'DECEASED');
ALTER TABLE "public"."Member" ALTER COLUMN "membershipStatus" DROP DEFAULT;
ALTER TABLE "Member" ALTER COLUMN "membershipStatus" TYPE "MembershipStatus_new" USING ("membershipStatus"::text::"MembershipStatus_new");
ALTER TYPE "MembershipStatus" RENAME TO "MembershipStatus_old";
ALTER TYPE "MembershipStatus_new" RENAME TO "MembershipStatus";
DROP TYPE "public"."MembershipStatus_old";
ALTER TABLE "Member" ALTER COLUMN "membershipStatus" SET DEFAULT 'ACTIVE';
COMMIT;

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "userEmail" TEXT,
ADD COLUMN     "userName" TEXT;
