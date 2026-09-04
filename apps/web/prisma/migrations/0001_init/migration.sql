CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'OPERATOR', 'REVIEWER');
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'GENERATING_COPY', 'COPY_READY', 'GENERATING_ASSETS', 'RENDERING', 'REVIEW_REQUIRED', 'APPROVED', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'COLLECTING_METRICS', 'FAILED');
CREATE TYPE "JobType" AS ENUM ('COPY_GENERATION', 'ASSET_GENERATION', 'VIDEO_RENDER', 'PUBLISH', 'METRICS_COLLECTION');
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

CREATE TABLE "User" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" VARCHAR(255) NOT NULL,
  "passwordHash" VARCHAR(255) NOT NULL,
  "role" "UserRole" NOT NULL DEFAULT 'OPERATOR',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

CREATE TABLE "Content" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "title" VARCHAR(200),
  "topic" VARCHAR(2000) NOT NULL,
  "body" TEXT,
  "platforms" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "createdById" UUID,
  CONSTRAINT "Content_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Content_status_createdAt_idx" ON "Content"("status", "createdAt");
CREATE INDEX "Content_createdById_createdAt_idx" ON "Content"("createdById", "createdAt");

CREATE TABLE "ContentVersion" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "version" INTEGER NOT NULL,
  "title" VARCHAR(200),
  "body" TEXT,
  "input" JSONB,
  "output" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "contentId" UUID NOT NULL,
  CONSTRAINT "ContentVersion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ContentVersion_contentId_version_key" ON "ContentVersion"("contentId", "version");
CREATE INDEX "ContentVersion_contentId_createdAt_idx" ON "ContentVersion"("contentId", "createdAt");

CREATE TABLE "TaskJob" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "type" "JobType" NOT NULL,
  "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
  "externalId" VARCHAR(255),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "errorCode" VARCHAR(100),
  "errorMessage" TEXT,
  "startedAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "contentId" UUID,
  CONSTRAINT "TaskJob_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TaskJob_externalId_key" ON "TaskJob"("externalId");
CREATE INDEX "TaskJob_status_createdAt_idx" ON "TaskJob"("status", "createdAt");
CREATE INDEX "TaskJob_contentId_createdAt_idx" ON "TaskJob"("contentId", "createdAt");

CREATE TABLE "PublishSchedule" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "platform" VARCHAR(50) NOT NULL,
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  "externalId" VARCHAR(255),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "contentId" UUID NOT NULL,
  CONSTRAINT "PublishSchedule_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PublishSchedule_scheduledAt_status_idx" ON "PublishSchedule"("scheduledAt", "status");
CREATE INDEX "PublishSchedule_contentId_platform_idx" ON "PublishSchedule"("contentId", "platform");

CREATE TABLE "SocialAccount" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "platform" VARCHAR(50) NOT NULL,
  "accountName" VARCHAR(120) NOT NULL,
  "externalId" VARCHAR(255),
  "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  "credentialsCipher" TEXT,
  "lastSyncedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SocialAccount_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SocialAccount_platform_accountName_key" ON "SocialAccount"("platform", "accountName");
CREATE INDEX "SocialAccount_platform_status_idx" ON "SocialAccount"("platform", "status");

CREATE TABLE "MetricSnapshot" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "platform" VARCHAR(50) NOT NULL,
  "capturedAt" TIMESTAMP(3) NOT NULL,
  "views" INTEGER NOT NULL DEFAULT 0,
  "likes" INTEGER NOT NULL DEFAULT 0,
  "comments" INTEGER NOT NULL DEFAULT 0,
  "favorites" INTEGER NOT NULL DEFAULT 0,
  "followers" INTEGER NOT NULL DEFAULT 0,
  "raw" JSONB,
  "contentId" UUID NOT NULL,
  CONSTRAINT "MetricSnapshot_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MetricSnapshot_contentId_platform_capturedAt_key" ON "MetricSnapshot"("contentId", "platform", "capturedAt");
CREATE INDEX "MetricSnapshot_platform_capturedAt_idx" ON "MetricSnapshot"("platform", "capturedAt");

CREATE TABLE "AuditLog" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "action" VARCHAR(100) NOT NULL,
  "entity" VARCHAR(100) NOT NULL,
  "entityId" VARCHAR(255),
  "detail" JSONB,
  "ip" VARCHAR(64),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" UUID,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuditLog_entity_entityId_createdAt_idx" ON "AuditLog"("entity", "entityId", "createdAt");
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");

ALTER TABLE "Content" ADD CONSTRAINT "Content_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ContentVersion" ADD CONSTRAINT "ContentVersion_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TaskJob" ADD CONSTRAINT "TaskJob_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PublishSchedule" ADD CONSTRAINT "PublishSchedule_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MetricSnapshot" ADD CONSTRAINT "MetricSnapshot_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
