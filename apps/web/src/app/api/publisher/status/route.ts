import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { getRequestId, jsonError } from "@/lib/http";
import { publisherFetch } from "@/lib/publisher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const response = await publisherFetch("/health", { signal: AbortSignal.timeout(5000) });
        const data = await response.json().catch(() => null);
        return NextResponse.json({ data: { online: response.ok, service: data } }, { status: response.ok ? 200 : 503, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return NextResponse.json({ data: { online: false, service: null }, error: { message: "发布服务不可用", requestId } }, { status: 503, headers: { "x-request-id": requestId } });
    }
}
