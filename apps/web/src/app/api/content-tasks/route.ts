import { JobType, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { getContentQueue } from "@/lib/queue";
import { createContentTaskSchema } from "@/lib/validation";

export async function GET(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const url = new URL(request.url);
        const page = Math.max(Number(url.searchParams.get("page") || "1"), 1);
        const pageSize = Math.min(Math.max(Number(url.searchParams.get("pageSize") || "20"), 1), 100);
        const status = url.searchParams.get("status");
        const personaId = url.searchParams.get("personaId");
        const where: Prisma.ContentTaskWhereInput = {
            ...(status ? { status: status as Prisma.ContentTaskWhereInput["status"] } : {}),
            ...(personaId ? { personaId } : {}),
        };
        const [items, total] = await db.$transaction([
            db.contentTask.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { persona: { select: { id: true, name: true, avatarUrl: true } }, topic: { select: { id: true, title: true } }, jobs: { orderBy: { createdAt: "desc" }, take: 1 }, videos: { orderBy: { createdAt: "desc" }, take: 1 }, publishTasks: { orderBy: { scheduledAt: "asc" }, take: 3 } } }),
            db.contentTask.count({ where }),
        ]);
        return NextResponse.json({ data: { items, page, pageSize, total } }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取内容任务失败", 500, requestId);
    }
}

export async function POST(request: Request) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const parsed = createContentTaskSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("内容任务参数不正确", 400, requestId);
        const input = parsed.data;
        if (input.topicId) {
            const topic = await db.topic.findUnique({ where: { id: input.topicId }, select: { id: true } });
            if (!topic) return jsonError("选题不存在", 404, requestId);
        }
        if (input.personaId) {
            const persona = await db.persona.findUnique({ where: { id: input.personaId }, select: { id: true } });
            if (!persona) return jsonError("数字人不存在", 404, requestId);
        }
        const task = await db.$transaction(async (tx) => {
            const item = await tx.contentTask.create({ data: { topicId: input.topicId, topicText: input.topicText, title: input.title, platforms: input.platforms, personaId: input.personaId, createdById: session.id, status: input.generateCopy ? "COPY_GENERATING" : "DRAFT", versions: [{ version: 1, input: { topicText: input.topicText, platforms: input.platforms }, createdAt: new Date().toISOString() } as Prisma.InputJsonValue] } });
            if (input.topicId) await tx.topic.update({ where: { id: input.topicId }, data: { status: "USED" } }).catch(() => undefined);
            await tx.auditLog.create({ data: { action: "CONTENT_TASK_CREATED", entity: "ContentTask", entityId: item.id, userId: session.id, detail: { platforms: input.platforms, personaId: input.personaId || null } } });
            return item;
        });
        if (!input.generateCopy) return NextResponse.json({ data: task }, { status: 201, headers: { "x-request-id": requestId } });
        const job = await db.taskJob.create({ data: { type: JobType.COPY_GENERATION, contentTaskId: task.id } });
        try {
            await getContentQueue().add("copy-generation", { taskJobId: job.id, contentTaskId: task.id, requestedBy: session.id }, { jobId: job.id });
        } catch (queueError) {
            const message = queueError instanceof Error ? queueError.message : "QUEUE_UNAVAILABLE";
            await db.$transaction([
                db.taskJob.update({ where: { id: job.id }, data: { status: "FAILED", errorCode: "QUEUE_UNAVAILABLE", errorMessage: message, finishedAt: new Date() } }),
                db.contentTask.update({ where: { id: task.id }, data: { status: "FAILED" } }),
            ]);
            return jsonError("任务队列暂时不可用，请稍后重试", 503, requestId);
        }
        return NextResponse.json({ data: task, job: { id: job.id, type: job.type, status: job.status } }, { status: 202, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("创建内容任务失败", 500, requestId);
    }
}
