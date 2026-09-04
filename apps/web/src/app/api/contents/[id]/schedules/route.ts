import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { scheduleSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const { id } = await context.params;
        const parsed = scheduleSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success || parsed.data.scheduledAt.getTime() <= Date.now()) return jsonError("发布时间必须是未来时间", 400, requestId);
        const content = await db.content.findUnique({ where: { id }, select: { id: true, status: true } });
        if (!content) return jsonError("内容不存在", 404, requestId);
        if (!["COPY_READY", "APPROVED", "SCHEDULED"].includes(content.status)) return jsonError("当前内容状态不允许排期", 409, requestId);
        const schedule = await db.$transaction(async (tx) => {
            const item = await tx.publishSchedule.create({ data: { contentId: id, platform: parsed.data.platform, scheduledAt: parsed.data.scheduledAt } });
            await tx.content.update({ where: { id }, data: { status: "SCHEDULED" } });
            await tx.auditLog.create({ data: { action: "CONTENT_SCHEDULED", entity: "PublishSchedule", entityId: item.id, userId: session.id, detail: { contentId: id, platform: item.platform, scheduledAt: item.scheduledAt.toISOString() } } });
            return item;
        });
        return NextResponse.json({ data: schedule }, { status: 201, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("创建发布计划失败", 500, requestId);
    }
}
