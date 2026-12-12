-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "Sex" AS ENUM ('MALE', 'FEMALE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "Visibility" AS ENUM ('PRIVATE', 'PUBLIC');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('DRAFT', 'PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "InheritanceType" AS ENUM ('AUTOSOMAL_RECESSIVE', 'Z_LINKED_RECESSIVE');

-- CreateEnum
CREATE TYPE "BirdRequestStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'ADDED', 'DECLINED');

-- CreateEnum
CREATE TYPE "ClutchStatus" AS ENUM ('PLANNED', 'LAID', 'HATCHED', 'CLOSED');

-- CreateTable
CREATE TABLE "StoredFile" (
    "key" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoredFile_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "avatarFile" TEXT,
    "loftName" TEXT,
    "location" TEXT,
    "bio" TEXT,
    "website" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userAgent" TEXT,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Species" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scientificName" TEXT NOT NULL,

    CONSTRAINT "Species_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Breed" (
    "id" TEXT NOT NULL,
    "speciesId" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Breed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bird" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ringNumber" TEXT NOT NULL,
    "ringAuthority" TEXT,
    "sex" "Sex" NOT NULL DEFAULT 'UNKNOWN',
    "color" TEXT,
    "pattern" TEXT,
    "breed" TEXT,
    "bloodline" TEXT,
    "country" TEXT,
    "region" TEXT,
    "loft" TEXT,
    "hatchDate" TIMESTAMP(3),
    "birthYear" INTEGER,
    "notes" TEXT,
    "fatherId" TEXT,
    "motherId" TEXT,
    "speciesId" TEXT NOT NULL,
    "ownerId" TEXT,
    "visibility" "Visibility" NOT NULL DEFAULT 'PRIVATE',
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'DRAFT',
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Bird_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BirdAlias" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "birdId" TEXT NOT NULL,

    CONSTRAINT "BirdAlias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BirdImage" (
    "id" TEXT NOT NULL,
    "birdId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "alt" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BirdImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PedigreeSource" (
    "id" TEXT NOT NULL,
    "birdId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "page" INTEGER NOT NULL,
    "sourceNote" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PedigreeSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaceResult" (
    "id" TEXT NOT NULL,
    "birdId" TEXT NOT NULL,
    "eventName" TEXT NOT NULL,
    "distanceKm" DOUBLE PRECISION,
    "position" INTEGER,
    "totalEntrants" INTEGER,
    "date" TIMESTAMP(3),
    "notes" TEXT,

    CONSTRAINT "RaceResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeneticRule" (
    "id" TEXT NOT NULL,
    "speciesId" TEXT NOT NULL,
    "ruleKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "inheritance" "InheritanceType" NOT NULL,
    "description" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeneticRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BirdGenotype" (
    "id" TEXT NOT NULL,
    "birdId" TEXT NOT NULL,
    "ruleKey" TEXT NOT NULL,
    "genotype" TEXT NOT NULL,
    "evidence" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "BirdGenotype_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Collection" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CollectionBird" (
    "collectionId" TEXT NOT NULL,
    "birdId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CollectionBird_pkey" PRIMARY KEY ("collectionId","birdId")
);

-- CreateTable
CREATE TABLE "BreedingPair" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "ownerId" TEXT NOT NULL,
    "sireId" TEXT NOT NULL,
    "damId" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BreedingPair_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Clutch" (
    "id" TEXT NOT NULL,
    "pairId" TEXT NOT NULL,
    "laidAt" TIMESTAMP(3),
    "eggs" INTEGER NOT NULL DEFAULT 0,
    "hatched" INTEGER NOT NULL DEFAULT 0,
    "status" "ClutchStatus" NOT NULL DEFAULT 'PLANNED',
    "notes" TEXT,

    CONSTRAINT "Clutch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Offspring" (
    "id" TEXT NOT NULL,
    "clutchId" TEXT NOT NULL,
    "birdId" TEXT NOT NULL,

    CONSTRAINT "Offspring_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Simulation" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "ruleKey" TEXT NOT NULL,
    "sireGenotype" TEXT NOT NULL,
    "damGenotype" TEXT NOT NULL,
    "resultJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Simulation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BirdRequest" (
    "id" TEXT NOT NULL,
    "birdName" TEXT NOT NULL,
    "ringNumber" TEXT,
    "details" TEXT,
    "contactName" TEXT,
    "contactEmail" TEXT,
    "source" TEXT NOT NULL DEFAULT 'FORM',
    "status" "BirdRequestStatus" NOT NULL DEFAULT 'OPEN',
    "adminNote" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BirdRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Species_name_key" ON "Species"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Breed_speciesId_name_key" ON "Breed"("speciesId", "name");

-- CreateIndex
CREATE INDEX "Bird_name_idx" ON "Bird"("name");

-- CreateIndex
CREATE INDEX "Bird_ringNumber_idx" ON "Bird"("ringNumber");

-- CreateIndex
CREATE INDEX "Bird_speciesId_verificationStatus_visibility_idx" ON "Bird"("speciesId", "verificationStatus", "visibility");

-- CreateIndex
CREATE INDEX "Bird_fatherId_idx" ON "Bird"("fatherId");

-- CreateIndex
CREATE INDEX "Bird_motherId_idx" ON "Bird"("motherId");

-- CreateIndex
CREATE INDEX "Bird_ownerId_idx" ON "Bird"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "BirdAlias_birdId_name_key" ON "BirdAlias"("birdId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "PedigreeSource_birdId_fileName_page_key" ON "PedigreeSource"("birdId", "fileName", "page");

-- CreateIndex
CREATE UNIQUE INDEX "GeneticRule_ruleKey_key" ON "GeneticRule"("ruleKey");

-- CreateIndex
CREATE UNIQUE INDEX "BirdGenotype_birdId_ruleKey_key" ON "BirdGenotype"("birdId", "ruleKey");

-- CreateIndex
CREATE INDEX "Collection_ownerId_idx" ON "Collection"("ownerId");

-- CreateIndex
CREATE INDEX "BreedingPair_ownerId_idx" ON "BreedingPair"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "Offspring_clutchId_birdId_key" ON "Offspring"("clutchId", "birdId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "BirdRequest_status_createdAt_idx" ON "BirdRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "BirdRequest_userId_idx" ON "BirdRequest"("userId");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Breed" ADD CONSTRAINT "Breed_speciesId_fkey" FOREIGN KEY ("speciesId") REFERENCES "Species"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bird" ADD CONSTRAINT "Bird_fatherId_fkey" FOREIGN KEY ("fatherId") REFERENCES "Bird"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bird" ADD CONSTRAINT "Bird_motherId_fkey" FOREIGN KEY ("motherId") REFERENCES "Bird"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bird" ADD CONSTRAINT "Bird_speciesId_fkey" FOREIGN KEY ("speciesId") REFERENCES "Species"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bird" ADD CONSTRAINT "Bird_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BirdAlias" ADD CONSTRAINT "BirdAlias_birdId_fkey" FOREIGN KEY ("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BirdImage" ADD CONSTRAINT "BirdImage_birdId_fkey" FOREIGN KEY ("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedigreeSource" ADD CONSTRAINT "PedigreeSource_birdId_fkey" FOREIGN KEY ("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaceResult" ADD CONSTRAINT "RaceResult_birdId_fkey" FOREIGN KEY ("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneticRule" ADD CONSTRAINT "GeneticRule_speciesId_fkey" FOREIGN KEY ("speciesId") REFERENCES "Species"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BirdGenotype" ADD CONSTRAINT "BirdGenotype_birdId_fkey" FOREIGN KEY ("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionBird" ADD CONSTRAINT "CollectionBird_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "Collection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionBird" ADD CONSTRAINT "CollectionBird_birdId_fkey" FOREIGN KEY ("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BreedingPair" ADD CONSTRAINT "BreedingPair_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BreedingPair" ADD CONSTRAINT "BreedingPair_sireId_fkey" FOREIGN KEY ("sireId") REFERENCES "Bird"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BreedingPair" ADD CONSTRAINT "BreedingPair_damId_fkey" FOREIGN KEY ("damId") REFERENCES "Bird"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Clutch" ADD CONSTRAINT "Clutch_pairId_fkey" FOREIGN KEY ("pairId") REFERENCES "BreedingPair"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Offspring" ADD CONSTRAINT "Offspring_clutchId_fkey" FOREIGN KEY ("clutchId") REFERENCES "Clutch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Offspring" ADD CONSTRAINT "Offspring_birdId_fkey" FOREIGN KEY ("birdId") REFERENCES "Bird"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Simulation" ADD CONSTRAINT "Simulation_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BirdRequest" ADD CONSTRAINT "BirdRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
