import { JobType } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { getContentQueue } from "@/lib/queue";
import { generateVideoSchema } from "@/lib/validation";

/** 生成视频：组装 persona 参考图 + 口播稿提示词 → video-gateway（即梦 Seedance） */
const GENERATABLE = ["COPY_READY", "VIDEO_READY", "IN_REVIEW", "DRAFT", "FAILED"];

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const { id } = await context.params;
        const parsed = generateVideoSchema.safeParse(await request.json().catch(() => ({})));
        if (!parsed.success) return jsonError("视频生成参数不正确", 400, requestId);
        const task = await db.contentTask.findUnique({ where: { id }, select: { id: true, status: true, personaId: true } });
        if (!task) return jsonError("内容任务不存在", 404, requestId);
        if (!GENERATABLE.includes(task.status)) return jsonError(`当前状态（${task.status}）不允许生成视频`, 409, requestId);
        const asset = await db.videoAsset.create({ data: { contentTaskId: id, prompt: parsed.data.prompt, durationSec: parsed.data.seconds, size: parsed.data.size, status: "QUEUED" } });
        await db.contentTask.update({ where: { id }, data: { status: "VIDEO_GENERATING" } });
        const job = await db.taskJob.create({ data: { type: JobType.VIDEO_GENERATION, contentTaskId: id, externalId: asset.id } });
        try {
            await getContentQueue().add("video-generation", { taskJobId: job.id, contentTaskId: id, videoAssetId: asset.id, personaId: task.personaId || undefined, prompt: parsed.data.prompt, seconds: parsed.data.seconds, size: parsed.data.size, model: parsed.data.model, requestedBy: session.id }, { jobId: job.id });
        } catch (queueError) {
            const message = queueError instanceof Error ? queueError.message : "QUEUE_UNAVAILABLE";
            await db.$transaction([
                db.taskJob.update({ where: { id: job.id }, data: { status: "FAILED", errorCode: "QUEUE_UNAVAILABLE", errorMessage: message, finishedAt: new Date() } }),
                db.videoAsset.update({ where: { id: asset.id }, data: { status: "FAILED", error: message } }),
                db.contentTask.update({ where: { id }, data: { status: "FAILED" } }),
            ]);
            return jsonError("任务队列暂时不可用，请稍后重试", 503, requestId);
        }
        return NextResponse.json({ data: { job: { id: job.id }, videoAsset: asset } }, { status: 202, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("生成视频失败", 500, requestId);
    }
}
