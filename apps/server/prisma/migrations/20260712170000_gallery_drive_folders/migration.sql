-- Gallery collections now source photos from a Google Drive folder shared
-- with the backend's service account (no uploads).
ALTER TABLE "GalleryCollection" ADD COLUMN "driveFolderId" TEXT;
ALTER TABLE "GalleryCollection" ADD COLUMN "driveFolderName" TEXT;
