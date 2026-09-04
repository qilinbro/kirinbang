import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";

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
