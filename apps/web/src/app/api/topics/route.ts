import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { createTopicSchema } from "@/lib/validation";

export async function GET(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const url = new URL(request.url);
        const page = Math.max(Number(url.searchParams.get("page") || "1"), 1);
        const pageSize = Math.min(Math.max(Number(url.searchParams.get("pageSize") || "20"), 1), 100);
        const status = url.searchParams.get("status");
        const where: Prisma.TopicWhereInput = status ? { status } : {};
        const [items, total] = await db.$transaction([
            db.topic.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { tasks: { select: { id: true, title: true, status: true }, take: 3 } } }),
            db.topic.count({ where }),
        ]);
        return NextResponse.json({ data: { items, page, pageSize, total } }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取选题失败", 500, requestId);
    }
}

export async function POST(request: Request) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const parsed = createTopicSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("选题参数不正确", 400, requestId);
        const topic = await db.topic.create({ data: { ...parsed.data, createdById: session.id } });
        await db.auditLog.create({ data: { action: "TOPIC_CREATED", entity: "Topic", entityId: topic.id, userId: session.id } });
        return NextResponse.json({ data: topic }, { status: 201, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("创建选题失败", 500, requestId);
    }
}
