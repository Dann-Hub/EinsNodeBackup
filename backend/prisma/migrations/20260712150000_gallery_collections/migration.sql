-- CreateTable
CREATE TABLE "GalleryCollection" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "eventDate" TIMESTAMP(3),
    "coverImageUrl" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GalleryCollection_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "GalleryItem" ADD COLUMN     "collectionId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "GalleryCollection_slug_key" ON "GalleryCollection"("slug");

-- AddForeignKey
ALTER TABLE "GalleryItem" ADD CONSTRAINT "GalleryItem_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "GalleryCollection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
