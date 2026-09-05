import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { updateContentTaskSchema } from "@/lib/validation";

/** 状态流转：submit-review 依据当前产物决定目标状态；approve/reject 为审核动作 */
const SUBMIT_TARGETS: Record<string, "IN_REVIEW"> = { COPY_READY: "IN_REVIEW", VIDEO_READY: "IN_REVIEW" };
const APPROVE_SOURCES = ["COPY_READY", "VIDEO_READY", "IN_REVIEW"];

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { id } = await context.params;
        const task = await db.contentTask.findUnique({ where: { id }, include: { persona: true, topic: { select: { id: true, title: true } }, jobs: { orderBy: { createdAt: "desc" }, take: 20 }, videos: { orderBy: { createdAt: "desc" } }, publishTasks: { orderBy: { scheduledAt: "asc" } }, metrics: { orderBy: { capturedAt: "desc" }, take: 30 }, leads: { select: { id: true, name: true, status: true } } } });
        if (!task) return jsonError("内容任务不存在", 404, requestId);
        return NextResponse.json({ data: task }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取内容任务失败", 500, requestId);
    }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const { id } = await context.params;
        const parsed = updateContentTaskSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("内容任务参数不正确", 400, requestId);
        const task = await db.contentTask.findUnique({ where: { id }, select: { id: true, status: true } });
        if (!task) return jsonError("内容任务不存在", 404, requestId);
        const { action, reason, ...fields } = parsed.data;
        let nextStatus: string | undefined;
        if (action === "submit-review") {
            nextStatus = SUBMIT_TARGETS[task.status];
            if (!nextStatus) return jsonError(`当前状态（${task.status}）不允许提交审核，需先有文案或视频产物`, 409, requestId);
        } else if (action === "approve") {
            if (!APPROVE_SOURCES.includes(task.status)) return jsonError(`当前状态（${task.status}）不允许审核通过`, 409, requestId);
            nextStatus = "APPROVED";
        } else if (action === "reject") {
            if (![...APPROVE_SOURCES, "APPROVED"].includes(task.status)) return jsonError(`当前状态（${task.status}）不允许驳回`, 409, requestId);
            nextStatus = "DRAFT";
        }
        const updated = await db.$transaction(async (tx) => {
            const item = await tx.contentTask.update({ where: { id }, data: { ...fields, ...(nextStatus ? { status: nextStatus as never } : {}) } });
            if (action) {
                const actionName = action === "submit-review" ? "CONTENT_SUBMITTED" : action === "approve" ? "CONTENT_APPROVED" : "CONTENT_REJECTED";
                await tx.auditLog.create({ data: { action: actionName, entity: "ContentTask", entityId: id, userId: session.id, detail: { from: task.status, to: nextStatus, reason: reason || null } } });
            } else if (Object.keys(fields).length > 0) {
                await tx.auditLog.create({ data: { action: "CONTENT_UPDATED", entity: "ContentTask", entityId: id, userId: session.id, detail: { fields: Object.keys(fields) } } });
            }
            return item;
        });
        return NextResponse.json({ data: updated }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("更新内容任务失败", 500, requestId);
    }
}
