import { z } from "zod";

export const createContentSchema = z.object({
    topic: z.string().trim().min(2).max(2000),
    title: z.string().trim().max(200).optional(),
    platforms: z.array(z.string().trim().min(1).max(50)).min(1).max(10).default(["xiaohongshu"]),
    metadata: z.record(z.string(), z.unknown()).optional(),
});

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

export const scheduleSchema = z.object({
    platform: z.string().trim().min(2).max(50),
    scheduledAt: z.coerce.date(),
});
