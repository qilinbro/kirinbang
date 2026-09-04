import type { Job } from "bullmq";
import { Worker } from "bullmq";

import { JobStatus, Prisma } from "@prisma/client";

import { db } from "./lib/db";
import { getEnv } from "./lib/env";
import { logger } from "./lib/logger";
import { getRedis } from "./lib/redis";

type PipelineJob = { taskJobId: string; contentId: string; requestedBy?: string };

async function runCopyGeneration(job: Job<PipelineJob>) {
    const env = getEnv();
    if (!env.LLM_BASE_URL || !env.LLM_API_KEY) throw new Error("LLM_PROVIDER_NOT_CONFIGURED");
    const content = await db.content.findUnique({ where: { id: job.data.contentId }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } });
    if (!content) throw new Error("CONTENT_NOT_FOUND");
    const endpoint = env.LLM_BASE_URL.replace(/\/$/, "") + "/chat/completions";
    const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + env.LLM_API_KEY },
        body: JSON.stringify({ model: env.LLM_MODEL, temperature: 0.7, response_format: { type: "json_object" }, messages: [{ role: "system", content: "你是中文内容运营编辑。只返回 JSON，字段必须包含 title、body、hashtags、hook。" }, { role: "user", content: "请围绕以下选题生成适合多个平台改写的内容包。选题：" + content.topic + "。目标平台：" + content.platforms.join(",") }] }),
        signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) throw new Error("LLM_HTTP_" + response.status);
    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const outputText = payload.choices?.[0]?.message?.content;
    if (!outputText) throw new Error("LLM_EMPTY_RESPONSE");
    let output: Record<string, unknown>;
    try {
        output = JSON.parse(outputText) as Record<string, unknown>;
    } catch {
        output = { body: outputText };
    }
    const latestVersion = content.versions[0];
    await db.$transaction([
        db.content.update({ where: { id: content.id }, data: { title: typeof output.title === "string" ? output.title : content.title, body: typeof output.body === "string" ? output.body : outputText, status: "COPY_READY", metadata: { provider: "openai-compatible", model: env.LLM_MODEL } } }),
        ...(latestVersion ? [db.contentVersion.update({ where: { id: latestVersion.id }, data: { title: typeof output.title === "string" ? output.title : latestVersion.title, body: typeof output.body === "string" ? output.body : outputText, output: output as Prisma.InputJsonValue } })] : []),
    ]);
}

const redis = getRedis();
const worker = new Worker<PipelineJob>("content-pipeline", async (job) => {
    await db.taskJob.update({ where: { id: job.data.taskJobId }, data: { status: JobStatus.RUNNING, attempts: { increment: 1 }, startedAt: new Date(), errorCode: null, errorMessage: null } });
    try {
        if (job.name !== "copy-generation") throw new Error("UNSUPPORTED_PIPELINE_JOB_" + job.name);
        await runCopyGeneration(job);
        await db.taskJob.update({ where: { id: job.data.taskJobId }, data: { status: JobStatus.SUCCEEDED, finishedAt: new Date() } });
    } catch (error) {
        const message = error instanceof Error ? error.message : "UNKNOWN_WORKER_ERROR";
        await db.taskJob.update({ where: { id: job.data.taskJobId }, data: { status: JobStatus.FAILED, finishedAt: new Date(), errorCode: message.slice(0, 100), errorMessage: message } });
        await db.content.update({ where: { id: job.data.contentId }, data: { status: "FAILED" } }).catch(() => undefined);
        throw error;
    }
}, { connection: redis, concurrency: getEnv().WORKER_CONCURRENCY });

worker.on("completed", (job) => logger.info({ jobId: job.id, name: job.name }, "pipeline job completed"));
worker.on("failed", (job, error) => logger.error({ jobId: job?.id, name: job?.name, error: error.message }, "pipeline job failed"));

async function shutdown(signal: string) {
    logger.info({ signal }, "worker shutting down");
    await worker.close();
    await db.$disconnect();
    await redis.quit();
    process.exit(0);
}

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
logger.info({ concurrency: getEnv().WORKER_CONCURRENCY }, "content worker started");
