-- Rework gallery Drive/Photos access to per-collection, minimum-privilege
-- OAuth (drive.file + photospicker.mediaitems.readonly) instead of the
-- broad drive.readonly "connect a Google account" flow. Existing
-- collections depended on the broad scope and can't keep working once it's
-- narrowed, so they're retired here; manually-uploaded photos are detached
-- rather than deleted.

-- AddColumn: per-collection Drive credential (Drive-sourced collections only)
ALTER TABLE "GalleryCollection" ADD COLUMN "driveRefreshToken" TEXT;
ALTER TABLE "GalleryCollection" ADD COLUMN "driveAccountEmail" TEXT;

-- Detach manually-uploaded photos from their collection before the cascade
-- delete below would otherwise wipe them.
UPDATE "GalleryItem" SET "collectionId" = NULL WHERE "collectionId" IS NOT NULL;

-- Existing collections were all Drive-sourced under the old drive.readonly
-- flow and have no usable credential under the new scopes.
DELETE FROM "GalleryCollection";

-- DropForeignKey
ALTER TABLE "GoogleAccount" DROP CONSTRAINT "GoogleAccount_connectedById_fkey";

-- DropTable
DROP TABLE "GoogleAccount";
