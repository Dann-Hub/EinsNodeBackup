-- AlterEnum
-- Kept in its own migration: ALTER TYPE ... ADD VALUE cannot run inside a
-- transaction block on older PostgreSQL, and Prisma wraps each migration file
-- in one. Same reason the MemberCategory/OpportunityCategory additions are
-- isolated in theirs.
ALTER TYPE "PaymentStatus" ADD VALUE 'SUCCESS';
ALTER TYPE "PaymentStatus" ADD VALUE 'FAILED';
ALTER TYPE "PaymentStatus" ADD VALUE 'ABANDONED';
