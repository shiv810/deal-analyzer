-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "filename" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "textContent" TEXT,
    "documentType" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Developer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "contactInfo" TEXT,
    "totalPetitions" INTEGER NOT NULL DEFAULT 0,
    "successRate" REAL NOT NULL DEFAULT 0.0,
    "averageProjectSize" REAL NOT NULL DEFAULT 0.0,
    "firstSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActivityAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "specializationAreas" TEXT,
    "commonPatterns" TEXT,
    "riskProfile" TEXT NOT NULL DEFAULT 'unknown'
);

-- CreateTable
CREATE TABLE "Petition" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "petitionNumber" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "submissionDate" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "petitionType" TEXT NOT NULL,
    "address" TEXT,
    "parcelId" TEXT,
    "jurisdiction" TEXT,
    "currentZoning" TEXT,
    "proposedZoning" TEXT,
    "lotSize" REAL,
    "proposedUnits" INTEGER,
    "typeConfidence" REAL NOT NULL DEFAULT 0.5,
    "classificationReason" TEXT,
    "developerId" TEXT,
    "documentId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Petition_developerId_fkey" FOREIGN KEY ("developerId") REFERENCES "Developer" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Petition_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DeveloperInsight" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "developerId" TEXT NOT NULL,
    "insightType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "confidence" REAL NOT NULL DEFAULT 0.5,
    "impact" TEXT NOT NULL DEFAULT 'medium',
    "evidenceCount" INTEGER NOT NULL DEFAULT 1,
    "dataPoints" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "DeveloperInsight_developerId_fkey" FOREIGN KEY ("developerId") REFERENCES "Developer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PetitionInsight" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "petitionId" TEXT NOT NULL,
    "insightType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "confidence" REAL NOT NULL DEFAULT 0.5,
    "relatedData" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PetitionInsight_petitionId_fkey" FOREIGN KEY ("petitionId") REFERENCES "Petition" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SystemIntelligence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "confidence" REAL NOT NULL DEFAULT 0.5,
    "jurisdiction" TEXT,
    "timeframe" TEXT,
    "sampleSize" INTEGER NOT NULL DEFAULT 0,
    "metrics" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "Document_uploadedAt_idx" ON "Document"("uploadedAt");

-- CreateIndex
CREATE INDEX "Document_status_idx" ON "Document"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Developer_name_key" ON "Developer"("name");

-- CreateIndex
CREATE INDEX "Developer_name_idx" ON "Developer"("name");

-- CreateIndex
CREATE INDEX "Developer_lastActivityAt_idx" ON "Developer"("lastActivityAt");

-- CreateIndex
CREATE UNIQUE INDEX "Petition_petitionNumber_key" ON "Petition"("petitionNumber");

-- CreateIndex
CREATE INDEX "Petition_submissionDate_idx" ON "Petition"("submissionDate");

-- CreateIndex
CREATE INDEX "Petition_status_idx" ON "Petition"("status");

-- CreateIndex
CREATE INDEX "Petition_petitionType_idx" ON "Petition"("petitionType");

-- CreateIndex
CREATE INDEX "Petition_developerId_idx" ON "Petition"("developerId");

-- CreateIndex
CREATE INDEX "DeveloperInsight_developerId_idx" ON "DeveloperInsight"("developerId");

-- CreateIndex
CREATE INDEX "DeveloperInsight_insightType_idx" ON "DeveloperInsight"("insightType");

-- CreateIndex
CREATE INDEX "PetitionInsight_petitionId_idx" ON "PetitionInsight"("petitionId");

-- CreateIndex
CREATE INDEX "PetitionInsight_insightType_idx" ON "PetitionInsight"("insightType");

-- CreateIndex
CREATE INDEX "SystemIntelligence_category_idx" ON "SystemIntelligence"("category");

-- CreateIndex
CREATE INDEX "SystemIntelligence_createdAt_idx" ON "SystemIntelligence"("createdAt");
