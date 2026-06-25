-- CreateEnum
CREATE TYPE "MemberCategory" AS ENUM ('FRESHER', 'CONTINUING');

-- AlterTable
ALTER TABLE "Member" ADD COLUMN     "memberCategory" "MemberCategory" NOT NULL DEFAULT 'FRESHER';

-- CreateTable
CREATE TABLE "AcademicYear" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AcademicYear_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DuesConfiguration" (
    "id" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "newMemberDues" DECIMAL(10,2) NOT NULL,
    "continuingMemberDues" DECIMAL(10,2) NOT NULL,
    "membershipCardFee" DECIMAL(10,2) NOT NULL,
    "tshirtFee" DECIMAL(10,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DuesConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AcademicYear_name_key" ON "AcademicYear"("name");

-- AddForeignKey
ALTER TABLE "DuesConfiguration" ADD CONSTRAINT "DuesConfiguration_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
