import { JobType } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { getContentQueue } from "@/lib/queue";
import { createPublishTaskSchema } from "@/lib/validation";

export const runtime = "nodejs";

const SCHEDULABLE = ["VIDEO_READY", "IN_REVIEW", "APPROVED"];

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { id } = await context.params;
        const tasks = await db.publishTask.findMany({ where: { contentTaskId: id }, orderBy: { scheduledAt: "asc" } });
        return NextResponse.json({ data: { items: tasks } }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取发布任务失败", 500, requestId);
    }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const { id } = await context.params;
        const parsed = createPublishTaskSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success || parsed.data.scheduledAt.getTime() <= Date.now()) return jsonError("发布参数不正确或时间不是未来时间", 400, requestId);
        const task = await db.contentTask.findUnique({ where: { id }, select: { id: true, status: true } });
        if (!task) return jsonError("内容任务不存在", 404, requestId);
        if (!SCHEDULABLE.includes(task.status)) return jsonError(`当前状态（${task.status}）不允许排期，需先有视频产物`, 409, requestId);
        const video = await db.videoAsset.findUnique({ where: { id: parsed.data.videoAssetId }, select: { id: true, status: true, contentTaskId: true } });
        if (!video || video.contentTaskId !== id) return jsonError("视频资产不存在或不属于该内容任务", 404, requestId);
        if (video.status !== "READY") return jsonError("视频尚未生成完成", 409, requestId);
        const publishTask = await db.$transaction(async (tx) => {
            const item = await tx.publishTask.create({ data: { contentTaskId: id, platform: parsed.data.platform, publisherAccountId: parsed.data.publisherAccountId, videoAssetId: parsed.data.videoAssetId, title: parsed.data.title, body: parsed.data.body, coverUrl: parsed.data.coverUrl, scheduledAt: parsed.data.scheduledAt } });
            await tx.contentTask.update({ where: { id }, data: { status: "APPROVED" } });
            await tx.auditLog.create({ data: { action: "PUBLISH_SCHEDULED", entity: "PublishTask", entityId: item.id, userId: session.id, detail: { contentTaskId: id, platform: item.platform, scheduledAt: item.scheduledAt.toISOString() } } });
            return item;
        });
        const job = await db.taskJob.create({ data: { type: JobType.PUBLISH, contentTaskId: id, externalId: publishTask.id } });
        try {
            await getContentQueue().add("publish", { taskJobId: job.id, contentTaskId: id, publishTaskId: publishTask.id }, { jobId: job.id, delay: Math.max(publishTask.scheduledAt.getTime() - Date.now(), 0) });
        } catch (queueError) {
            const message = queueError instanceof Error ? queueError.message : "QUEUE_UNAVAILABLE";
            await db.$transaction([
                db.taskJob.update({ where: { id: job.id }, data: { status: "FAILED", errorCode: "QUEUE_UNAVAILABLE", errorMessage: message, finishedAt: new Date() } }),
                db.publishTask.update({ where: { id: publishTask.id }, data: { status: "FAILED", error: message } }),
            ]);
            return jsonError("任务队列暂时不可用，请稍后重试", 503, requestId);
        }
        return NextResponse.json({ data: publishTask }, { status: 201, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("创建发布任务失败", 500, requestId);
    }
}
