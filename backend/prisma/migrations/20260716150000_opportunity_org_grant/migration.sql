-- Offering organization + Grant category for opportunities.
ALTER TYPE "OpportunityCategory" ADD VALUE 'GRANT';
ALTER TABLE "Opportunity" ADD COLUMN "org" TEXT;
