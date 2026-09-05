import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { updateTopicSchema } from "@/lib/validation";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { id } = await context.params;
        const parsed = updateTopicSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("选题参数不正确", 400, requestId);
        const topic = await db.topic.findUnique({ where: { id }, select: { id: true } });
        if (!topic) return jsonError("选题不存在", 404, requestId);
        const updated = await db.topic.update({ where: { id }, data: parsed.data });
        return NextResponse.json({ data: updated }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("更新选题失败", 500, requestId);
    }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { id } = await context.params;
        const topic = await db.topic.findUnique({ where: { id }, select: { id: true, tasks: { select: { id: true }, take: 1 } } });
        if (!topic) return jsonError("选题不存在", 404, requestId);
        if (topic.tasks.length > 0) return jsonError("该选题已关联内容任务，只能归档不能删除", 409, requestId);
        await db.topic.delete({ where: { id } });
        return NextResponse.json({ data: { id } }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("删除选题失败", 500, requestId);
    }
}
