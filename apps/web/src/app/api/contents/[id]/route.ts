import { NextResponse } from "next/server";
import { z } from "zod";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";

const reviewActionSchema = z.object({
    action: z.enum(["approve", "reject"]),
    reason: z.string().trim().max(500).optional(),
});

const APPROVABLE_STATUSES = ["COPY_READY", "REVIEW_REQUIRED", "GENERATING_ASSETS", "RENDERING"];
const REJECTABLE_STATUSES = [...APPROVABLE_STATUSES, "APPROVED"];

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { id } = await context.params;
        const content = await db.content.findUnique({ where: { id }, include: { versions: { orderBy: { version: "desc" } }, jobs: { orderBy: { createdAt: "desc" } }, schedules: { orderBy: { scheduledAt: "asc" } }, metrics: { orderBy: { capturedAt: "desc" }, take: 30 } } });
        if (!content) return jsonError("内容不存在", 404, requestId);
        return NextResponse.json({ data: content }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取内容失败", 500, requestId);
    }
}

/** 审核：通过（→APPROVED）/ 驳回（→DRAFT，可修改后重新提交） */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const { id } = await context.params;
        const parsed = reviewActionSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("审核参数不正确", 400, requestId);
        const content = await db.content.findUnique({ where: { id }, select: { id: true, status: true } });
        if (!content) return jsonError("内容不存在", 404, requestId);
        const { action, reason } = parsed.data;
        const allowed = action === "approve" ? APPROVABLE_STATUSES : REJECTABLE_STATUSES;
        if (!allowed.includes(content.status)) return jsonError(`当前状态（${content.status}）不允许该操作`, 409, requestId);
        const nextStatus = action === "approve" ? "APPROVED" : "DRAFT";
        const updated = await db.$transaction(async (tx) => {
            const item = await tx.content.update({ where: { id }, data: { status: nextStatus } });
            await tx.auditLog.create({ data: { action: action === "approve" ? "CONTENT_APPROVED" : "CONTENT_REJECTED", entity: "Content", entityId: id, userId: session.id, detail: { from: content.status, to: nextStatus, reason: reason || null } } });
            return item;
        });
        return NextResponse.json({ data: updated }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("审核操作失败", 500, requestId);
    }
}
