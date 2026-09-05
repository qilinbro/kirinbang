import { z } from "zod";

const envSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    AUTH_SECRET: z.string().min(32),
    AUTH_COOKIE_NAME: z.string().default("kb_session"),
    APP_ORIGIN: z.string().url().default("http://localhost:3000"),
    CREDENTIALS_ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/),
    LLM_BASE_URL: z.string().url().optional(),
    LLM_API_KEY: z.string().min(1).optional(),
    LLM_MODEL: z.string().min(1).default("gpt-4o-mini"),
    // 视觉模型（图片理解：房源图分析等），智谱 glm-4v-flash 为免费档
    VISION_BASE_URL: z.string().url().optional(),
    VISION_API_KEY: z.string().min(1).optional(),
    VISION_MODEL: z.string().min(1).optional(),
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(2),
    PUBLISHER_URL: z.string().url().default("http://127.0.0.1:8600"),
    PUBLISHER_INTERNAL_TOKEN: z.string().min(1).optional(),
    VIDEO_GATEWAY_URL: z.string().url().default("http://127.0.0.1:8610"),
    VIDEO_POLL_INTERVAL_MS: z.coerce.number().int().min(2000).max(60000).default(10000),
    VIDEO_POLL_TIMEOUT_MS: z.coerce.number().int().min(60000).max(30 * 60 * 1000).default(15 * 60 * 1000),
    // worker 发布前把视频下载到该目录（需与 publisher 容器共享卷），publisher 按 filePath 读取
    PUBLISH_FILES_DIR: z.string().min(1).default("/tmp/kirinbang-publish"),
    DOWNLOADER_URL: z.string().url().default("http://127.0.0.1:8620"),
    DOWNLOADER_INTERNAL_TOKEN: z.string().min(1).optional(),
});

let cached: z.infer<typeof envSchema> | undefined;

export function getEnv() {
    if (!cached) {
        cached = envSchema.parse({
            NODE_ENV: process.env.NODE_ENV,
            DATABASE_URL: process.env.DATABASE_URL,
            REDIS_URL: process.env.REDIS_URL,
            AUTH_SECRET: process.env.AUTH_SECRET,
            AUTH_COOKIE_NAME: process.env.AUTH_COOKIE_NAME,
            APP_ORIGIN: process.env.APP_ORIGIN,
            CREDENTIALS_ENCRYPTION_KEY: process.env.CREDENTIALS_ENCRYPTION_KEY,
            LLM_BASE_URL: process.env.LLM_BASE_URL,
            LLM_API_KEY: process.env.LLM_API_KEY,
            LLM_MODEL: process.env.LLM_MODEL,
            VISION_BASE_URL: process.env.VISION_BASE_URL,
            VISION_API_KEY: process.env.VISION_API_KEY,
            VISION_MODEL: process.env.VISION_MODEL,
            WORKER_CONCURRENCY: process.env.WORKER_CONCURRENCY,
            PUBLISHER_URL: process.env.PUBLISHER_URL,
            PUBLISHER_INTERNAL_TOKEN: process.env.PUBLISHER_INTERNAL_TOKEN,
            VIDEO_GATEWAY_URL: process.env.VIDEO_GATEWAY_URL,
            VIDEO_POLL_INTERVAL_MS: process.env.VIDEO_POLL_INTERVAL_MS,
            VIDEO_POLL_TIMEOUT_MS: process.env.VIDEO_POLL_TIMEOUT_MS,
            PUBLISH_FILES_DIR: process.env.PUBLISH_FILES_DIR,
            DOWNLOADER_URL: process.env.DOWNLOADER_URL,
            DOWNLOADER_INTERNAL_TOKEN: process.env.DOWNLOADER_INTERNAL_TOKEN,
        });
    }
    return cached;
}
