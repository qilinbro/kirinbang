import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { harnessFetch, harnessStatusSchema, isSameOrigin } from "@/lib/deepseek-harness";
import { getEnv } from "@/lib/env";
import { getRequestId, jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
    const requestId = getRequestId(request);
    try {
        if ((await requireSession()).role !== "ADMIN") return jsonError("仅管理员可操作 Harness", 403, requestId);
        if (!isSameOrigin(request, getEnv().APP_ORIGIN)) return jsonError("请求来源无效", 403, requestId);
        const { action } = await context.params;
        if (!["start", "stop", "launch"].includes(action)) return jsonError("操作不存在", 404, requestId);
        const response = await harnessFetch(`/${action}` as "/start" | "/stop" | "/launch");
        const payload = await response.json();
        if (action === "launch") {
            const url = new URL(payload.url);
            if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.pathname !== "/" || url.username || url.password || !url.searchParams.get("token")) throw new Error("INVALID_LAUNCH");
            return new NextResponse(null, { status: 303, headers: { Location: url.href, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "x-request-id": requestId } });
        }
        const data = harnessStatusSchema.parse(payload.data);
        return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store", "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("Harness 操作失败，请刷新服务状态", 503, requestId);
    }
}
