-- CreateEnum
CREATE TYPE "public"."UserRole" AS ENUM ('ADMIN', 'OPERATOR', 'REVIEWER');

-- CreateEnum
CREATE TYPE "public"."ContentStatus" AS ENUM ('DRAFT', 'COPY_GENERATING', 'COPY_READY', 'VIDEO_GENERATING', 'VIDEO_READY', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'FAILED');

-- CreateEnum
CREATE TYPE "public"."JobType" AS ENUM ('COPY_GENERATION', 'VIDEO_GENERATION', 'PUBLISH', 'METRICS_COLLECTION');

-- CreateEnum
CREATE TYPE "public"."JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."LeadStatus" AS ENUM ('NEW', 'CONTACTED', 'INTERESTED', 'WON', 'LOST');

-- CreateTable
CREATE TABLE "public"."User" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "passwordHash" VARCHAR(255) NOT NULL,
    "role" "public"."UserRole" NOT NULL DEFAULT 'OPERATOR',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AuditLog" (
    "id" UUID NOT NULL,
    "action" VARCHAR(100) NOT NULL,
    "entity" VARCHAR(100) NOT NULL,
    "entityId" VARCHAR(255),
    "detail" JSONB,
    "ip" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" UUID,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Topic" (
    "id" UUID NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "note" TEXT,
    "platforms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" VARCHAR(30) NOT NULL DEFAULT 'OPEN',
    "source" VARCHAR(100),
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ContentTask" (
    "id" UUID NOT NULL,
    "title" VARCHAR(200),
    "topicText" VARCHAR(2000) NOT NULL,
    "body" TEXT,
    "hashtags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "platforms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "public"."ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "versions" JSONB[] DEFAULT ARRAY[]::JSONB[],
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" UUID,
    "topicId" UUID,
    "personaId" UUID,

    CONSTRAINT "ContentTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TaskJob" (
    "id" UUID NOT NULL,
    "type" "public"."JobType" NOT NULL,
    "status" "public"."JobStatus" NOT NULL DEFAULT 'QUEUED',
    "externalId" VARCHAR(255),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "errorCode" VARCHAR(100),
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "contentTaskId" UUID,

    CONSTRAINT "TaskJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Persona" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "avatarUrl" VARCHAR(1000),
    "voice" VARCHAR(120),
    "style" VARCHAR(500),
    "industry" VARCHAR(200),
    "positioning" VARCHAR(500),
    "notes" TEXT,
    "status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Persona_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."VideoAsset" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(50) NOT NULL DEFAULT 'video-gateway',
    "externalTaskId" VARCHAR(255),
    "prompt" TEXT,
    "url" VARCHAR(2000),
    "durationSec" INTEGER,
    "size" VARCHAR(30),
    "status" VARCHAR(30) NOT NULL DEFAULT 'QUEUED',
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "contentTaskId" UUID NOT NULL,

    CONSTRAINT "VideoAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PublishTask" (
    "id" UUID NOT NULL,
    "platform" VARCHAR(50) NOT NULL,
    "publisherAccountId" VARCHAR(255) NOT NULL,
    "videoAssetId" UUID,
    "title" VARCHAR(200),
    "body" TEXT,
    "coverUrl" VARCHAR(1000),
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "externalPublishId" VARCHAR(255),
    "publishRecord" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "contentTaskId" UUID NOT NULL,

    CONSTRAINT "PublishTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SocialAccount" (
    "id" UUID NOT NULL,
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

-- CreateTable
CREATE TABLE "public"."MetricSnapshot" (
    "id" UUID NOT NULL,
    "platform" VARCHAR(50) NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "comments" INTEGER NOT NULL DEFAULT 0,
    "favorites" INTEGER NOT NULL DEFAULT 0,
    "followers" INTEGER NOT NULL DEFAULT 0,
    "raw" JSONB,
    "contentTaskId" UUID NOT NULL,

    CONSTRAINT "MetricSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Lead" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(30),
    "sourcePlatform" VARCHAR(50),
    "sourceContentId" UUID,
    "status" "public"."LeadStatus" NOT NULL DEFAULT 'NEW',
    "note" TEXT,
    "assigneeId" UUID,
    "lastContactedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Conversation" (
    "id" UUID NOT NULL,
    "channel" VARCHAR(50) NOT NULL DEFAULT 'manual',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "leadId" UUID NOT NULL,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Message" (
    "id" UUID NOT NULL,
    "direction" VARCHAR(20) NOT NULL,
    "content" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "conversationId" UUID NOT NULL,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "public"."User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "public"."User"("role");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_createdAt_idx" ON "public"."AuditLog"("entity", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "public"."AuditLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Topic_status_createdAt_idx" ON "public"."Topic"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ContentTask_status_createdAt_idx" ON "public"."ContentTask"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ContentTask_createdById_createdAt_idx" ON "public"."ContentTask"("createdById", "createdAt");

-- CreateIndex
CREATE INDEX "ContentTask_personaId_idx" ON "public"."ContentTask"("personaId");

-- CreateIndex
CREATE UNIQUE INDEX "TaskJob_externalId_key" ON "public"."TaskJob"("externalId");

-- CreateIndex
CREATE INDEX "TaskJob_status_createdAt_idx" ON "public"."TaskJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "TaskJob_contentTaskId_createdAt_idx" ON "public"."TaskJob"("contentTaskId", "createdAt");

-- CreateIndex
CREATE INDEX "Persona_status_createdAt_idx" ON "public"."Persona"("status", "createdAt");

-- CreateIndex
CREATE INDEX "VideoAsset_contentTaskId_createdAt_idx" ON "public"."VideoAsset"("contentTaskId", "createdAt");

-- CreateIndex
CREATE INDEX "VideoAsset_status_createdAt_idx" ON "public"."VideoAsset"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PublishTask_scheduledAt_status_idx" ON "public"."PublishTask"("scheduledAt", "status");

-- CreateIndex
CREATE INDEX "PublishTask_contentTaskId_platform_idx" ON "public"."PublishTask"("contentTaskId", "platform");

-- CreateIndex
CREATE INDEX "SocialAccount_platform_status_idx" ON "public"."SocialAccount"("platform", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SocialAccount_platform_accountName_key" ON "public"."SocialAccount"("platform", "accountName");

-- CreateIndex
CREATE INDEX "MetricSnapshot_platform_capturedAt_idx" ON "public"."MetricSnapshot"("platform", "capturedAt");

-- CreateIndex
CREATE UNIQUE INDEX "MetricSnapshot_contentTaskId_platform_capturedAt_key" ON "public"."MetricSnapshot"("contentTaskId", "platform", "capturedAt");

-- CreateIndex
CREATE INDEX "Lead_status_createdAt_idx" ON "public"."Lead"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Lead_assigneeId_idx" ON "public"."Lead"("assigneeId");

-- CreateIndex
CREATE INDEX "Lead_sourceContentId_idx" ON "public"."Lead"("sourceContentId");

-- CreateIndex
CREATE INDEX "Conversation_leadId_updatedAt_idx" ON "public"."Conversation"("leadId", "updatedAt");

-- CreateIndex
CREATE INDEX "Message_conversationId_occurredAt_idx" ON "public"."Message"("conversationId", "occurredAt");

-- AddForeignKey
ALTER TABLE "public"."AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Topic" ADD CONSTRAINT "Topic_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ContentTask" ADD CONSTRAINT "ContentTask_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ContentTask" ADD CONSTRAINT "ContentTask_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "public"."Topic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ContentTask" ADD CONSTRAINT "ContentTask_personaId_fkey" FOREIGN KEY ("personaId") REFERENCES "public"."Persona"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TaskJob" ADD CONSTRAINT "TaskJob_contentTaskId_fkey" FOREIGN KEY ("contentTaskId") REFERENCES "public"."ContentTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."VideoAsset" ADD CONSTRAINT "VideoAsset_contentTaskId_fkey" FOREIGN KEY ("contentTaskId") REFERENCES "public"."ContentTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PublishTask" ADD CONSTRAINT "PublishTask_videoAssetId_fkey" FOREIGN KEY ("videoAssetId") REFERENCES "public"."VideoAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PublishTask" ADD CONSTRAINT "PublishTask_contentTaskId_fkey" FOREIGN KEY ("contentTaskId") REFERENCES "public"."ContentTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MetricSnapshot" ADD CONSTRAINT "MetricSnapshot_contentTaskId_fkey" FOREIGN KEY ("contentTaskId") REFERENCES "public"."ContentTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Lead" ADD CONSTRAINT "Lead_sourceContentId_fkey" FOREIGN KEY ("sourceContentId") REFERENCES "public"."ContentTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Lead" ADD CONSTRAINT "Lead_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Conversation" ADD CONSTRAINT "Conversation_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "public"."Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Message" ADD CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "public"."Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
