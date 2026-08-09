-- Public event-card metadata: category eyebrow + short excerpt.
ALTER TABLE "Event" ADD COLUMN "category" TEXT;
ALTER TABLE "Event" ADD COLUMN "excerpt" TEXT;
