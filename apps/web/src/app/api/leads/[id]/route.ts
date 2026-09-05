import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { updateLeadSchema } from "@/lib/validation";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { id } = await context.params;
        const lead = await db.lead.findUnique({ where: { id }, include: { sourceContent: { select: { id: true, title: true, platforms: true } }, assignee: { select: { id: true, email: true } }, conversations: { orderBy: { updatedAt: "desc" }, include: { messages: { orderBy: { occurredAt: "asc" } } } } } });
        if (!lead) return jsonError("线索不存在", 404, requestId);
        return NextResponse.json({ data: lead }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取线索失败", 500, requestId);
    }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const { id } = await context.params;
        const parsed = updateLeadSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("线索参数不正确", 400, requestId);
        const lead = await db.lead.findUnique({ where: { id }, select: { id: true, status: true } });
        if (!lead) return jsonError("线索不存在", 404, requestId);
        const { status, ...fields } = parsed.data;
        const updated = await db.$transaction(async (tx) => {
            const item = await tx.lead.update({ where: { id }, data: fields });
            if (status && status !== lead.status) {
                await tx.lead.update({ where: { id }, data: { status } });
                await tx.auditLog.create({ data: { action: "LEAD_STATUS_CHANGED", entity: "Lead", entityId: id, userId: session.id, detail: { from: lead.status, to: status } } });
                return { ...item, status };
            }
            return item;
        });
        return NextResponse.json({ data: updated }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("更新线索失败", 500, requestId);
    }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { id } = await context.params;
        await db.lead.delete({ where: { id } });
        return NextResponse.json({ data: { id } }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("删除线索失败", 500, requestId);
    }
}
