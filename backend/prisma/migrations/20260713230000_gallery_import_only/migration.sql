-- Drive collections become one-time imports (like Google Photos): testing
-- confirmed drive.file folder grants don't expose the folder's children, so
-- live listing is impossible under the narrowed scope. Photos now always
-- live in GalleryItem/GCS and no Google credential is persisted at all.

ALTER TABLE "GalleryCollection" DROP COLUMN "driveFolderId";
ALTER TABLE "GalleryCollection" DROP COLUMN "driveFolderName";
ALTER TABLE "GalleryCollection" DROP COLUMN "driveRefreshToken";
ALTER TABLE "GalleryCollection" DROP COLUMN "driveAccountEmail";
