import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { id } = await context.params;
        const asset = await db.videoAsset.findUnique({ where: { id }, include: { contentTask: { select: { id: true, title: true, status: true } } } });
        if (!asset) return jsonError("视频资产不存在", 404, requestId);
        return NextResponse.json({ data: asset }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取视频资产失败", 500, requestId);
    }
}
