import { z } from "zod";

export const loginSchema = z.object({
    email: z.string().trim().email().max(255),
    password: z.string().min(8).max(128),
});

export const socialAccountSchema = z.object({
    platform: z.string().trim().min(2).max(50),
    accountName: z.string().trim().min(1).max(120),
    externalId: z.string().trim().max(255).optional(),
    credentials: z.record(z.string(), z.unknown()).optional(),
});

// ---- 选题 ----

export const createTopicSchema = z.object({
    title: z.string().trim().min(2).max(500),
    note: z.string().trim().max(5000).optional(),
    platforms: z.array(z.string().trim().min(1).max(50)).max(10).default([]),
    source: z.string().trim().max(100).optional(),
});

export const updateTopicSchema = z.object({
    title: z.string().trim().min(2).max(500).optional(),
    note: z.string().trim().max(5000).optional(),
    platforms: z.array(z.string().trim().min(1).max(50)).max(10).optional(),
    status: z.enum(["OPEN", "USED", "ARCHIVED"]).optional(),
});

// ---- 数字人 ----

export const personaSchema = z.object({
    name: z.string().trim().min(1).max(120),
    avatarUrl: z.string().trim().url().max(1000).optional(),
    voice: z.string().trim().max(120).optional(),
    style: z.string().trim().max(500).optional(),
    industry: z.string().trim().max(200).optional(),
    positioning: z.string().trim().max(500).optional(),
    notes: z.string().trim().max(5000).optional(),
    status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

// ---- 内容任务 ----

export const createContentTaskSchema = z.object({
    topicId: z.string().uuid().optional(),
    topicText: z.string().trim().min(2).max(2000),
    title: z.string().trim().max(200).optional(),
    platforms: z.array(z.string().trim().min(1).max(50)).min(1).max(10).default(["xiaohongshu"]),
    personaId: z.string().uuid().optional(),
    generateCopy: z.boolean().default(true),
});

export const updateContentTaskSchema = z.object({
    title: z.string().trim().max(200).optional(),
    body: z.string().max(20000).optional(),
    hashtags: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
    personaId: z.string().uuid().nullable().optional(),
    topicId: z.string().uuid().nullable().optional(),
    topicText: z.string().trim().min(2).max(2000).optional(),
    platforms: z.array(z.string().trim().min(1).max(50)).min(1).max(10).optional(),
    action: z.enum(["submit-review", "approve", "reject"]).optional(),
    reason: z.string().trim().max(500).optional(),
});

/** 文案生成参数（Workflow 文案节点暴露的可调项） */
export const generateCopySchema = z.object({
    style: z.enum(["professional", "casual", "sharp", "friendly"]).optional(),
    hookType: z.enum(["question", "story", "conflict", "data"]).optional(),
    lengthHint: z.enum(["15s", "30s", "60s"]).optional(),
});

export const generateVideoSchema = z.object({
    prompt: z.string().trim().max(5000).optional(),
    seconds: z.coerce.number().int().min(1).max(15).default(5),
    size: z.enum(["720x1280", "1280x720", "1080x1920", "1920x1080"]).default("720x1280"),
    model: z.string().trim().max(100).optional(),
});

// ---- 发布任务 ----

export const createPublishTaskSchema = z.object({
    platform: z.enum(["xiaohongshu", "shipinhao"]),
    publisherAccountId: z.string().trim().min(1).max(255),
    videoAssetId: z.string().uuid(),
    title: z.string().trim().max(200).optional(),
    body: z.string().max(20000).optional(),
    coverUrl: z.string().trim().max(1000).optional(),
    scheduledAt: z.coerce.date(),
});

// ---- 线索 CRM ----

export const leadStatuses = ["NEW", "CONTACTED", "INTERESTED", "WON", "LOST"] as const;

export const createLeadSchema = z.object({
    name: z.string().trim().min(1).max(120),
    phone: z.string().trim().regex(/^[\d+\-\s]{5,30}$/).optional(),
    sourcePlatform: z.string().trim().max(50).optional(),
    sourceContentId: z.string().uuid().optional(),
    note: z.string().trim().max(5000).optional(),
    assigneeId: z.string().uuid().optional(),
});

export const updateLeadSchema = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: z.string().trim().max(30).optional(),
    status: z.enum(leadStatuses).optional(),
    note: z.string().max(5000).optional(),
    assigneeId: z.string().uuid().nullable().optional(),
    lastContactedAt: z.coerce.date().nullable().optional(),
});

export const createMessageSchema = z.object({
    direction: z.enum(["inbound", "outbound"]),
    content: z.string().trim().min(1).max(10000),
    occurredAt: z.coerce.date().optional(),
});
