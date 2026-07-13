-- Staff invite flow: track when a user has proven ownership of their email
-- (consumed an emailed invite/reset token, or Google attested it during
-- sign-in). Google sign-in only auto-links staff accounts by email once this
-- is set, so a mistyped email at "Add Staff" can't be claimed by a stranger.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);
