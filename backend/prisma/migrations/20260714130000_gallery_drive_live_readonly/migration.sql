-- Drive collections go back to live listing: testing settled that drive.file
-- folder grants never expose the folder's children, so the Drive flow now
-- authorizes per collection with drive.readonly and stores the folder plus
-- its own refresh token (never selected into API responses or audit
-- snapshots; discarded, not revoked, on delete/re-link). Photos-sourced
-- collections keep their one-time-imported GalleryItem rows and no Google
-- fields.

ALTER TABLE "GalleryCollection" ADD COLUMN "driveFolderId" TEXT;
ALTER TABLE "GalleryCollection" ADD COLUMN "driveFolderName" TEXT;
ALTER TABLE "GalleryCollection" ADD COLUMN "driveRefreshToken" TEXT;
ALTER TABLE "GalleryCollection" ADD COLUMN "driveAccountEmail" TEXT;
