-- Permission system rework: collapse SUPER_ADMIN into ADMIN and attach
-- permissions to positions.
--
-- NOTE for dev databases created via `prisma db push` (no migration history):
-- run the UPDATE below by hand first, then `prisma db push` — db push cannot
-- shrink an enum while rows still hold the removed value.

-- 1. Migrate existing SUPER_ADMIN users so no row holds the removed value.
UPDATE "User" SET "role" = 'ADMIN' WHERE "role" = 'SUPER_ADMIN';

-- 2. Postgres cannot drop an enum value in place: build the new type and swap.
CREATE TYPE "UserRole_new" AS ENUM ('ADMIN', 'PATRON', 'MEMBER');
ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "role" TYPE "UserRole_new" USING ("role"::text::"UserRole_new");
ALTER TYPE "UserRole" RENAME TO "UserRole_old";
ALTER TYPE "UserRole_new" RENAME TO "UserRole";
DROP TYPE "UserRole_old";
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'MEMBER';

-- 3. Position-held permissions (code-defined catalog, data-driven assignment).
ALTER TABLE "Position" ADD COLUMN "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
