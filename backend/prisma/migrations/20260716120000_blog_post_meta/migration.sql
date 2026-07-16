-- Public blog card/byline metadata (tag, author) and estimated read time.
ALTER TABLE "BlogPost" ADD COLUMN "tag" TEXT;
ALTER TABLE "BlogPost" ADD COLUMN "author" TEXT;
ALTER TABLE "BlogPost" ADD COLUMN "readMins" INTEGER;
