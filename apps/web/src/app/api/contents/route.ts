import { JobType, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { getContentQueue } from "@/lib/queue";
import { createContentSchema } from "@/lib/validation";

export async function GET(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const url = new URL(request.url);
        const page = Math.max(Number(url.searchParams.get("page") || "1"), 1);
        const pageSize = Math.min(Math.max(Number(url.searchParams.get("pageSize") || "20"), 1), 100);
        const status = url.searchParams.get("status");
        const where = status ? { status: status as Prisma.ContentWhereInput["status"] } : {};
        const [items, total] = await db.$transaction([
            db.content.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { versions: { orderBy: { version: "desc" }, take: 1 }, jobs: { orderBy: { createdAt: "desc" }, take: 1 } } }),
            db.content.count({ where }),
        ]);
        return NextResponse.json({ data: { items, page, pageSize, total } }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取内容失败", 500, requestId);
    }
}

export async function POST(request: Request) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const parsed = createContentSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("内容参数不正确", 400, requestId);
        const content = await db.$transaction(async (tx) => {
            const item = await tx.content.create({ data: { ...parsed.data, metadata: parsed.data.metadata as Prisma.InputJsonValue | undefined, createdById: session.id, status: "GENERATING_COPY" } });
            await tx.contentVersion.create({ data: { contentId: item.id, version: 1, title: parsed.data.title, input: { topic: parsed.data.topic, platforms: parsed.data.platforms } } });
            await tx.auditLog.create({ data: { action: "CONTENT_CREATED", entity: "Content", entityId: item.id, userId: session.id, detail: { platforms: parsed.data.platforms } } });
            return item;
        });
        const job = await db.taskJob.create({ data: { type: JobType.COPY_GENERATION, contentId: content.id } });
        try {
            await getContentQueue().add("copy-generation", { taskJobId: job.id, contentId: content.id, requestedBy: session.id }, { jobId: job.id });
        } catch (queueError) {
            const message = queueError instanceof Error ? queueError.message : "QUEUE_UNAVAILABLE";
            await db.$transaction([
                db.taskJob.update({ where: { id: job.id }, data: { status: "FAILED", errorCode: "QUEUE_UNAVAILABLE", errorMessage: message, finishedAt: new Date() } }),
                db.content.update({ where: { id: content.id }, data: { status: "FAILED" } }),
                db.auditLog.create({ data: { action: "CONTENT_QUEUE_FAILED", entity: "TaskJob", entityId: job.id, userId: session.id, detail: { message } } }),
            ]);
            return jsonError("任务队列暂时不可用，请稍后重试", 503, requestId);
        }
        return NextResponse.json({ data: { content, job: { id: job.id, type: job.type, status: job.status } } }, { status: 202, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("创建内容失败", 500, requestId);
    }
}
