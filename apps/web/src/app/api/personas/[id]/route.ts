import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { personaSchema } from "@/lib/validation";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { id } = await context.params;
        const persona = await db.persona.findUnique({ where: { id }, include: { tasks: { orderBy: { createdAt: "desc" }, take: 10, select: { id: true, title: true, status: true, createdAt: true } } } });
        if (!persona) return jsonError("数字人不存在", 404, requestId);
        return NextResponse.json({ data: persona }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取数字人失败", 500, requestId);
    }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { id } = await context.params;
        const parsed = personaSchema.partial().safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("数字人参数不正确", 400, requestId);
        const persona = await db.persona.findUnique({ where: { id }, select: { id: true } });
        if (!persona) return jsonError("数字人不存在", 404, requestId);
        const updated = await db.persona.update({ where: { id }, data: parsed.data });
        return NextResponse.json({ data: updated }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("更新数字人失败", 500, requestId);
    }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { id } = await context.params;
        const persona = await db.persona.findUnique({ where: { id }, select: { id: true, tasks: { select: { id: true }, take: 1 } } });
        if (!persona) return jsonError("数字人不存在", 404, requestId);
        if (persona.tasks.length > 0) {
            await db.persona.update({ where: { id }, data: { status: "ARCHIVED" } });
            return NextResponse.json({ data: { id, archived: true } }, { headers: { "x-request-id": requestId } });
        }
        await db.persona.delete({ where: { id } });
        return NextResponse.json({ data: { id, archived: false } }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("删除数字人失败", 500, requestId);
    }
}
