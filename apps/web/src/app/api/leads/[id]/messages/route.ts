import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { createMessageSchema } from "@/lib/validation";

/** 人工录入聊天记录：无会话时自动创建 manual 会话；outbound 消息刷新 lastContactedAt */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const { id } = await context.params;
        const parsed = createMessageSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("消息参数不正确", 400, requestId);
        const lead = await db.lead.findUnique({ where: { id }, select: { id: true } });
        if (!lead) return jsonError("线索不存在", 404, requestId);
        const message = await db.$transaction(async (tx) => {
            let conversation = await tx.conversation.findFirst({ where: { leadId: id, channel: "manual" }, select: { id: true } });
            if (!conversation) conversation = await tx.conversation.create({ data: { leadId: id, channel: "manual" } });
            const item = await tx.message.create({ data: { conversationId: conversation.id, direction: parsed.data.direction, content: parsed.data.content, ...(parsed.data.occurredAt ? { occurredAt: parsed.data.occurredAt } : {}) } });
            await tx.conversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });
            if (parsed.data.direction === "outbound") {
                const current = await tx.lead.findUnique({ where: { id }, select: { status: true } });
                await tx.lead.update({ where: { id }, data: { lastContactedAt: new Date(), ...(current?.status === "NEW" ? { status: "CONTACTED" as const } : {}) } });
            }
            await tx.auditLog.create({ data: { action: "LEAD_MESSAGE_ADDED", entity: "Lead", entityId: id, userId: session.id, detail: { direction: parsed.data.direction } } });
            return item;
        });
        return NextResponse.json({ data: message }, { status: 201, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("录入聊天记录失败", 500, requestId);
    }
}
