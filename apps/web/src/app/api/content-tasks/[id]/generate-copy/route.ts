import { JobType, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { getContentQueue } from "@/lib/queue";
import { generateCopySchema } from "@/lib/validation";

/** 重新生成文案（DRAFT / FAILED / COPY_READY 状态可触发）；style/hookType/lengthHint 为可选生成参数 */
const REGENERATABLE = ["DRAFT", "FAILED", "COPY_READY"];

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const { id } = await context.params;
        const parsed = generateCopySchema.safeParse(await request.json().catch(() => ({})));
        if (!parsed.success) return jsonError("文案生成参数不正确", 400, requestId);
        const params = parsed.data;
        const task = await db.contentTask.findUnique({ where: { id }, select: { id: true, status: true, metadata: true } });
        if (!task) return jsonError("内容任务不存在", 404, requestId);
        if (!REGENERATABLE.includes(task.status)) return jsonError(`当前状态（${task.status}）不允许重新生成文案`, 409, requestId);
        await db.contentTask.update({
            where: { id },
            data: { status: "COPY_GENERATING", metadata: { ...((task.metadata as Prisma.InputJsonObject | undefined) || {}), copyParams: params } },
        });
        const job = await db.taskJob.create({ data: { type: JobType.COPY_GENERATION, contentTaskId: id } });
        try {
            await getContentQueue().add("copy-generation", { taskJobId: job.id, contentTaskId: id, requestedBy: session.id, copyParams: params }, { jobId: job.id });
        } catch (queueError) {
            const message = queueError instanceof Error ? queueError.message : "QUEUE_UNAVAILABLE";
            await db.$transaction([
                db.taskJob.update({ where: { id: job.id }, data: { status: "FAILED", errorCode: "QUEUE_UNAVAILABLE", errorMessage: message, finishedAt: new Date() } }),
                db.contentTask.update({ where: { id }, data: { status: "FAILED" } }),
            ]);
            return jsonError("任务队列暂时不可用，请稍后重试", 503, requestId);
        }
        return NextResponse.json({ data: job }, { status: 202, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("生成文案失败", 500, requestId);
    }
}
