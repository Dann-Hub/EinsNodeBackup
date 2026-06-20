/*
  Warnings:

  - A unique constraint covering the columns `[year]` on the table `DuesConfiguration` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `year` to the `DuesConfiguration` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "DuesConfiguration" DROP CONSTRAINT "DuesConfiguration_academicYearId_fkey";

-- AlterTable
ALTER TABLE "DuesConfiguration" ADD COLUMN     "year" TEXT NOT NULL,
ALTER COLUMN "academicYearId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "DuesConfiguration_year_key" ON "DuesConfiguration"("year");
