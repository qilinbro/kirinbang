import type { Job } from "bullmq";
import { Worker } from "bullmq";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { JobStatus, Prisma } from "@prisma/client";

import { db } from "./lib/db";
import { getEnv } from "./lib/env";
import { logger } from "./lib/logger";
import { getRedis } from "./lib/redis";

type PipelineJob = { taskJobId: string; contentTaskId: string; requestedBy?: string; copyParams?: { style?: string; hookType?: string; lengthHint?: string } };
type VideoJob = PipelineJob & { videoAssetId: string; personaId?: string; prompt?: string; seconds: number; size: string; model?: string };
type PublishJob = PipelineJob & { publishTaskId: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- 文案生成 ----------

async function runCopyGeneration(job: Job<PipelineJob>) {
    const env = getEnv();
    if (!env.LLM_BASE_URL || !env.LLM_API_KEY) throw new Error("LLM_PROVIDER_NOT_CONFIGURED");
    const task = await db.contentTask.findUnique({ where: { id: job.data.contentTaskId }, include: { persona: true, topic: true } });
    if (!task) throw new Error("CONTENT_TASK_NOT_FOUND");
    const personaHint = task.persona ? `。数字人人设：${task.persona.name}（定位：${task.persona.positioning || "未填写"}，风格：${task.persona.style || "自然口播"}），口播稿需符合该人设` : "";
    // Workflow 文案节点的可调参数（不传时提示词与基线完全一致）
    const STYLE_HINT: Record<string, string> = { professional: "语言风格：专业严谨，用数据与事实说话", casual: "语言风格：轻松口语化，像朋友聊天", sharp: "语言风格：犀利直接，观点鲜明敢下判断", friendly: "语言风格：亲切温和，多用第二人称拉近距离" };
    const HOOK_HINT: Record<string, string> = { question: "开头采用提问式钩子，直击目标人群痛点", story: "开头采用真实小故事切入，营造代入感", conflict: "开头采用反常识/冲突式钩子，制造认知张力", data: "开头采用具体数据或对比结果，建立可信度" };
    const LENGTH_HINT: Record<string, string> = { "15s": "口播稿目标时长 15 秒（约 60-80 字），只讲一个点", "30s": "口播稿目标时长 30 秒（约 130-160 字）", "60s": "口播稿目标时长 60 秒（约 260-320 字），结构完整" };
    const params = job.data.copyParams || {};
    const paramHint = [STYLE_HINT[params.style || ""], HOOK_HINT[params.hookType || ""], LENGTH_HINT[params.lengthHint || ""]].filter(Boolean).join("；");
    const endpoint = env.LLM_BASE_URL.replace(/\/$/, "") + "/chat/completions";
    const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + env.LLM_API_KEY },
        body: JSON.stringify({ model: env.LLM_MODEL, temperature: 0.7, response_format: { type: "json_object" }, messages: [{ role: "system", content: "你是中文内容运营编辑。只返回 JSON，字段必须包含 title、body、hashtags、hook、spoken_script（口播稿，若涉及数字人则用于视频生成）。" }, { role: "user", content: "请围绕以下选题生成内容包。选题：" + task.topicText + "。目标平台：" + task.platforms.join(",") + personaHint + (paramHint ? "。" + paramHint : "") }] }),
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
    const title = typeof output.title === "string" ? output.title : task.title;
    const body = typeof output.body === "string" ? output.body : outputText;
    const hashtags = Array.isArray(output.hashtags) ? output.hashtags.filter((h): h is string => typeof h === "string") : task.hashtags;
    const versions = [...(task.versions as Prisma.JsonValue[]), { version: (task.versions as unknown[]).length + 1, title, body, output, createdAt: new Date().toISOString() }] as Prisma.InputJsonValue[];
    await db.contentTask.update({
        where: { id: task.id },
        data: { title, body, hashtags, versions, status: "COPY_READY", metadata: { ...(task.metadata as Prisma.InputJsonObject | undefined), copyProvider: "openai-compatible", copyModel: env.LLM_MODEL } },
    });
}

// ---------- 视频生成（video-gateway / 即梦 Seedance） ----------

async function runVideoGeneration(job: Job<VideoJob>) {
    const env = getEnv();
    const task = await db.contentTask.findUnique({ where: { id: job.data.contentTaskId }, include: { persona: true } });
    if (!task) throw new Error("CONTENT_TASK_NOT_FOUND");
    const asset = await db.videoAsset.findUnique({ where: { id: job.data.videoAssetId } });
    if (!asset) throw new Error("VIDEO_ASSET_NOT_FOUND");

    // 提示词：显式 prompt > 口播稿/正文 > 选题
    const personaHint = task.persona ? `。人物形象：${task.persona.name}（${task.persona.positioning || ""}${task.persona.style ? "，风格：" + task.persona.style : ""}）` : "";
    const prompt = job.data.prompt || task.body || task.topicText;

    const form = new FormData();
    if (job.data.model) form.append("model", job.data.model);
    form.append("prompt", String(prompt) + personaHint);
    form.append("seconds", String(job.data.seconds));
    form.append("size", job.data.size);

    // 数字人参考图作为首帧
    if (task.persona?.avatarUrl) {
        const image = await fetch(task.persona.avatarUrl, { signal: AbortSignal.timeout(60000) });
        if (!image.ok) throw new Error("PERSONA_AVATAR_FETCH_" + image.status);
        const buffer = Buffer.from(await image.arrayBuffer());
        const ext = image.headers.get("content-type")?.includes("jpeg") ? "jpg" : "png";
        form.append("first_frame", new Blob([new Uint8Array(buffer)], { type: image.headers.get("content-type") || "image/png" }), `persona.${ext}`);
    }

    await db.videoAsset.update({ where: { id: asset.id }, data: { status: "GENERATING", prompt: String(prompt) } });
    const created = await fetch(env.VIDEO_GATEWAY_URL.replace(/\/$/, "") + "/v1/videos", { method: "POST", body: form, signal: AbortSignal.timeout(60000) });
    const createdBody = (await created.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!created.ok || !createdBody.id) throw new Error("VIDEO_GATEWAY_SUBMIT_FAILED: " + (createdBody.error?.message || created.status));
    await db.videoAsset.update({ where: { id: asset.id }, data: { externalTaskId: createdBody.id } });

    // 轮询直至完成 / 失败 / 超时
    const deadline = Date.now() + env.VIDEO_POLL_TIMEOUT_MS;
    for (;;) {
        await sleep(env.VIDEO_POLL_INTERVAL_MS);
        const polled = await fetch(env.VIDEO_GATEWAY_URL.replace(/\/$/, "") + "/v1/videos/" + createdBody.id, { signal: AbortSignal.timeout(30000) });
        const pollBody = (await polled.json().catch(() => ({}))) as { status?: string; content?: { video_url?: string }; error?: { message?: string } };
        if (pollBody.status === "completed" && pollBody.content?.video_url) {
            await db.videoAsset.update({ where: { id: asset.id }, data: { status: "READY", url: pollBody.content.video_url } });
            await db.contentTask.update({ where: { id: task.id }, data: { status: "VIDEO_READY" } });
            return;
        }
        if (pollBody.status === "failed" || pollBody.status === "cancelled") throw new Error("VIDEO_GENERATION_FAILED: " + (pollBody.error?.message || pollBody.status));
        if (Date.now() > deadline) throw new Error("VIDEO_GENERATION_TIMEOUT");
    }
}

// ---------- 定时发布（publisher） ----------

async function downloadTo(url: string, dir: string, name: string): Promise<string> {
    const response = await fetch(url, { signal: AbortSignal.timeout(300000) });
    if (!response.ok) throw new Error("DOWNLOAD_FAILED_" + response.status + ": " + url);
    await mkdir(dir, { recursive: true });
    const path = join(dir, name);
    await writeFile(path, Buffer.from(await response.arrayBuffer()));
    return path;
}

async function runPublish(job: Job<PublishJob>) {
    const env = getEnv();
    if (!env.PUBLISHER_INTERNAL_TOKEN) throw new Error("PUBLISHER_TOKEN_NOT_CONFIGURED");
    const publishTask = await db.publishTask.findUnique({ where: { id: job.data.publishTaskId }, include: { videoAsset: true, contentTask: true } });
    if (!publishTask) throw new Error("PUBLISH_TASK_NOT_FOUND");
    if (publishTask.status === "CANCELLED" || publishTask.status === "PUBLISHED") return;
    if (!publishTask.videoAsset?.url) throw new Error("VIDEO_ASSET_NOT_READY");
    await db.publishTask.update({ where: { id: publishTask.id }, data: { status: "PUBLISHING" } });

    // publisher 只接受服务器本地路径：先下载视频（封面）到共享目录
    const stamp = publishTask.id.slice(0, 8);
    const videoPath = await downloadTo(publishTask.videoAsset.url, env.PUBLISH_FILES_DIR, `video-${stamp}.mp4`);
    let coverPath: string | undefined;
    if (publishTask.coverUrl) coverPath = await downloadTo(publishTask.coverUrl, env.PUBLISH_FILES_DIR, `cover-${stamp}.png`).catch(() => undefined);

    const endpoint = env.PUBLISHER_URL.replace(/\/$/, "") + "/api/publish/video";
    const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + env.PUBLISHER_INTERNAL_TOKEN },
        body: JSON.stringify({
            accountId: publishTask.publisherAccountId,
            filePath: videoPath,
            cover: coverPath || publishTask.coverUrl,
            title: publishTask.title || publishTask.contentTask.title || undefined,
            desc: publishTask.body || publishTask.contentTask.body || undefined,
        }),
        signal: AbortSignal.timeout(600000),
    });
    const body = (await response.json().catch(() => ({}))) as { success?: boolean; data?: unknown; error?: string; logs?: string[] };
    if (!response.ok || !body.success) throw new Error("PUBLISH_FAILED: " + (body.error || response.status));
    await db.$transaction([
        db.publishTask.update({ where: { id: publishTask.id }, data: { status: "PUBLISHED", externalPublishId: typeof body.data === "object" && body.data ? String((body.data as Record<string, unknown>).note_id ?? (body.data as Record<string, unknown>).exportId ?? publishTask.id) : publishTask.id, publishRecord: { response: body.data ?? null, logs: body.logs ?? [] } as Prisma.InputJsonValue } }),
        db.contentTask.update({ where: { id: publishTask.contentTaskId }, data: { status: "PUBLISHED" } }),
    ]);
}

// ---------- Worker 主循环 ----------

const redis = getRedis();
const worker = new Worker<PipelineJob>("content-pipeline", async (job) => {
    await db.taskJob.update({ where: { id: job.data.taskJobId }, data: { status: JobStatus.RUNNING, attempts: { increment: 1 }, startedAt: new Date(), errorCode: null, errorMessage: null } });
    try {
        if (job.name === "copy-generation") await runCopyGeneration(job as Job<PipelineJob>);
        else if (job.name === "video-generation") await runVideoGeneration(job as unknown as Job<VideoJob>);
        else if (job.name === "publish") await runPublish(job as unknown as Job<PublishJob>);
        else throw new Error("UNSUPPORTED_PIPELINE_JOB_" + job.name);
        await db.taskJob.update({ where: { id: job.data.taskJobId }, data: { status: JobStatus.SUCCEEDED, finishedAt: new Date() } });
    } catch (error) {
        const message = error instanceof Error ? error.message : "UNKNOWN_WORKER_ERROR";
        await db.taskJob.update({ where: { id: job.data.taskJobId }, data: { status: JobStatus.FAILED, finishedAt: new Date(), errorCode: message.slice(0, 100), errorMessage: message } });
        // 生成类失败 → 内容任务 FAILED；发布失败 → 只标 PublishTask，不动内容任务
        if (job.name === "video-generation") await db.videoAsset.updateMany({ where: { id: (job.data as VideoJob).videoAssetId }, data: { status: "FAILED", error: message } }).catch(() => undefined);
        if (job.name !== "publish") await db.contentTask.update({ where: { id: job.data.contentTaskId }, data: { status: "FAILED" } }).catch(() => undefined);
        if (job.name === "publish") await db.publishTask.update({ where: { id: (job.data as PublishJob).publishTaskId }, data: { status: "FAILED", error: message } }).catch(() => undefined);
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
