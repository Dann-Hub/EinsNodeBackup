-- Small AVIF rendition for grid/card views, generated at upload/import time.
-- Null on older rows and when generation failed - readers fall back to imageUrl.
ALTER TABLE "GalleryItem" ADD COLUMN "thumbnailUrl" TEXT;
