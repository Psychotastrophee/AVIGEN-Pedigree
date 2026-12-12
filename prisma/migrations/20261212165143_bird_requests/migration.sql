-- CreateTable
CREATE TABLE "BirdRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "birdName" TEXT NOT NULL,
    "ringNumber" TEXT,
    "details" TEXT,
    "contactName" TEXT,
    "contactEmail" TEXT,
    "source" TEXT NOT NULL DEFAULT 'FORM',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "adminNote" TEXT,
    "userId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BirdRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "BirdRequest_status_createdAt_idx" ON "BirdRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "BirdRequest_userId_idx" ON "BirdRequest"("userId");
