import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { getDeepSeekHarnessConfig, saveDeepSeekHarnessConfig } from "@/lib/deepseek-harness";
import { getRequestId, jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        return NextResponse.json({ data: getDeepSeekHarnessConfig() }, { headers: { "x-request-id": requestId } });
    } catch {
        return jsonError("未登录", 401, requestId);
    }
}

export async function PUT(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const body = (await request.json().catch(() => null)) as { url?: string; token?: string } | null;
        if (!body?.url) return jsonError("请填写服务地址", 400, requestId);
        const saved = saveDeepSeekHarnessConfig({ url: body.url, token: body.token });
        return NextResponse.json({ data: saved }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError(error instanceof Error ? error.message : "保存失败", 400, requestId);
    }
}
