-- AVIGEN baseline migration (SQLite / Prisma 6.19)

CREATE TABLE "User" (
 "id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL, "email" TEXT NOT NULL UNIQUE,
 "passwordHash" TEXT NOT NULL, "role" TEXT NOT NULL DEFAULT 'USER',
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" DATETIME NOT NULL
);
CREATE TABLE "Session" (
 "id" TEXT NOT NULL PRIMARY KEY, "tokenHash" TEXT NOT NULL UNIQUE,"userId" TEXT NOT NULL,
 "expiresAt" DATETIME NOT NULL,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "Session_userId_fkey" FOREIGN KEY("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");
CREATE TABLE "Species"("id" TEXT NOT NULL PRIMARY KEY,"name" TEXT NOT NULL UNIQUE,"scientificName" TEXT NOT NULL);
CREATE TABLE "Breed"("id" TEXT NOT NULL PRIMARY KEY,"speciesId" TEXT NOT NULL,"name" TEXT NOT NULL,
 CONSTRAINT "Breed_speciesId_fkey" FOREIGN KEY("speciesId") REFERENCES "Species"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE UNIQUE INDEX "Breed_speciesId_name_key" ON "Breed"("speciesId","name");
CREATE TABLE "Bird"(
 "id" TEXT NOT NULL PRIMARY KEY,"name" TEXT NOT NULL,"ringNumber" TEXT NOT NULL,"ringAuthority" TEXT,
 "sex" TEXT NOT NULL DEFAULT 'UNKNOWN',"color" TEXT,"pattern" TEXT,"breed" TEXT,"bloodline" TEXT,
 "country" TEXT,"region" TEXT,"loft" TEXT,"hatchDate" DATETIME,"birthYear" INTEGER,
 "notes" TEXT,"fatherId" TEXT,"motherId" TEXT,"speciesId" TEXT NOT NULL,"ownerId" TEXT,
 "visibility" TEXT NOT NULL DEFAULT 'PRIVATE',"verificationStatus" TEXT NOT NULL DEFAULT 'DRAFT',
 "reviewNote" TEXT,"reviewedAt" DATETIME,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" DATETIME NOT NULL,
 CONSTRAINT "Bird_fatherId_fkey" FOREIGN KEY("fatherId") REFERENCES "Bird"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 CONSTRAINT "Bird_motherId_fkey" FOREIGN KEY("motherId") REFERENCES "Bird"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 CONSTRAINT "Bird_speciesId_fkey" FOREIGN KEY("speciesId") REFERENCES "Species"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "Bird_ownerId_fkey" FOREIGN KEY("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "Bird_name_idx" ON "Bird"("name");
CREATE INDEX "Bird_ringNumber_idx" ON "Bird"("ringNumber");
CREATE INDEX "Bird_speciesId_verificationStatus_visibility_idx" ON "Bird"("speciesId","verificationStatus","visibility");
CREATE INDEX "Bird_fatherId_idx" ON "Bird"("fatherId");
CREATE INDEX "Bird_motherId_idx" ON "Bird"("motherId");
CREATE INDEX "Bird_ownerId_idx" ON "Bird"("ownerId");
CREATE TABLE "BirdAlias"("id" TEXT NOT NULL PRIMARY KEY,"name" TEXT NOT NULL,"birdId" TEXT NOT NULL,
 CONSTRAINT "BirdAlias_birdId_fkey" FOREIGN KEY("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE UNIQUE INDEX "BirdAlias_birdId_name_key" ON "BirdAlias"("birdId","name");
CREATE TABLE "BirdImage"("id" TEXT NOT NULL PRIMARY KEY,"birdId" TEXT NOT NULL,"fileName" TEXT NOT NULL,"mimeType" TEXT NOT NULL,"alt" TEXT,"isPrimary" BOOLEAN NOT NULL DEFAULT false,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "BirdImage_birdId_fkey" FOREIGN KEY("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE TABLE "PedigreeSource"("id" TEXT NOT NULL PRIMARY KEY,"birdId" TEXT NOT NULL,"fileName" TEXT NOT NULL,"page" INTEGER NOT NULL,"sourceNote" TEXT,"verified" BOOLEAN NOT NULL DEFAULT false,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "PedigreeSource_birdId_fkey" FOREIGN KEY("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE UNIQUE INDEX "PedigreeSource_birdId_fileName_page_key" ON "PedigreeSource"("birdId","fileName","page");
CREATE TABLE "RaceResult"("id" TEXT NOT NULL PRIMARY KEY,"birdId" TEXT NOT NULL,"eventName" TEXT NOT NULL,"distanceKm" REAL,"position" INTEGER,"totalEntrants" INTEGER,"date" DATETIME,"notes" TEXT,
 CONSTRAINT "RaceResult_birdId_fkey" FOREIGN KEY("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE TABLE "GeneticRule"("id" TEXT NOT NULL PRIMARY KEY,"speciesId" TEXT NOT NULL,"ruleKey" TEXT NOT NULL UNIQUE,"title" TEXT NOT NULL,"inheritance" TEXT NOT NULL,"description" TEXT NOT NULL,"sourceUrl" TEXT NOT NULL,"enabled" BOOLEAN NOT NULL DEFAULT true,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "GeneticRule_speciesId_fkey" FOREIGN KEY("speciesId") REFERENCES "Species"("id") ON DELETE RESTRICT ON UPDATE CASCADE);
CREATE TABLE "BirdGenotype"("id" TEXT NOT NULL PRIMARY KEY,"birdId" TEXT NOT NULL,"ruleKey" TEXT NOT NULL,"genotype" TEXT NOT NULL,"evidence" TEXT,"verified" BOOLEAN NOT NULL DEFAULT false,
 CONSTRAINT "BirdGenotype_birdId_fkey" FOREIGN KEY("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE UNIQUE INDEX "BirdGenotype_birdId_ruleKey_key" ON "BirdGenotype"("birdId","ruleKey");
CREATE TABLE "Collection"("id" TEXT NOT NULL PRIMARY KEY,"name" TEXT NOT NULL,"description" TEXT,"ownerId" TEXT NOT NULL,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "Collection_ownerId_fkey" FOREIGN KEY("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE INDEX "Collection_ownerId_idx" ON "Collection"("ownerId");
CREATE TABLE "CollectionBird"("collectionId" TEXT NOT NULL,"birdId" TEXT NOT NULL,"addedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "CollectionBird_pkey" PRIMARY KEY ("collectionId","birdId"),
 CONSTRAINT "CollectionBird_collectionId_fkey" FOREIGN KEY("collectionId") REFERENCES "Collection"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "CollectionBird_birdId_fkey" FOREIGN KEY("birdId") REFERENCES "Bird"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE TABLE "BreedingPair"("id" TEXT NOT NULL PRIMARY KEY,"name" TEXT,"ownerId" TEXT NOT NULL,"sireId" TEXT NOT NULL,"damId" TEXT NOT NULL,"notes" TEXT,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "BreedingPair_ownerId_fkey" FOREIGN KEY("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "BreedingPair_sireId_fkey" FOREIGN KEY("sireId") REFERENCES "Bird"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "BreedingPair_damId_fkey" FOREIGN KEY("damId") REFERENCES "Bird"("id") ON DELETE RESTRICT ON UPDATE CASCADE);
CREATE INDEX "BreedingPair_ownerId_idx" ON "BreedingPair"("ownerId");
CREATE TABLE "Clutch"("id" TEXT NOT NULL PRIMARY KEY,"pairId" TEXT NOT NULL,"laidAt" DATETIME,"eggs" INTEGER NOT NULL DEFAULT 0,"hatched" INTEGER NOT NULL DEFAULT 0,"status" TEXT NOT NULL DEFAULT 'PLANNED',"notes" TEXT,
 CONSTRAINT "Clutch_pairId_fkey" FOREIGN KEY("pairId") REFERENCES "BreedingPair"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE TABLE "Offspring"("id" TEXT NOT NULL PRIMARY KEY,"clutchId" TEXT NOT NULL,"birdId" TEXT NOT NULL,
 CONSTRAINT "Offspring_clutchId_fkey" FOREIGN KEY("clutchId") REFERENCES "Clutch"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "Offspring_birdId_fkey" FOREIGN KEY("birdId") REFERENCES "Bird"("id") ON DELETE RESTRICT ON UPDATE CASCADE);
CREATE UNIQUE INDEX "Offspring_clutchId_birdId_key" ON "Offspring"("clutchId","birdId");
CREATE TABLE "Simulation"("id" TEXT NOT NULL PRIMARY KEY,"ownerId" TEXT NOT NULL,"ruleKey" TEXT NOT NULL,"sireGenotype" TEXT NOT NULL,"damGenotype" TEXT NOT NULL,"resultJson" JSONB NOT NULL,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "Simulation_ownerId_fkey" FOREIGN KEY("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE TABLE "AuditLog"("id" TEXT NOT NULL PRIMARY KEY,"actorId" TEXT,"action" TEXT NOT NULL,"entityType" TEXT NOT NULL,"entityId" TEXT,"details" JSONB,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE);
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
