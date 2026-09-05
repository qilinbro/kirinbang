import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { getRequestId, jsonError } from "@/lib/http";
import { isAllowedPublisherRoute, publisherFetch } from "@/lib/publisher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function proxy(request: Request, context: { params: Promise<{ path: string[] }> }) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const { path: segments } = await context.params;
        const path = segments.join("/");
        if (!isAllowedPublisherRoute(path)) return jsonError("不允许访问该发布服务接口", 404, requestId);
        const url = new URL(request.url);
        const body = ["GET", "HEAD"].includes(request.method) ? undefined : await request.text();
        const response = await publisherFetch("/api/" + path + url.search, {
            method: request.method,
            body,
            headers: body ? { "content-type": request.headers.get("content-type") || "application/json" } : undefined,
        });
        const payload = await response.text();
        return new NextResponse(payload, { status: response.status, headers: { "content-type": response.headers.get("content-type") || "application/json", "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        const message = error instanceof Error && error.name === "TimeoutError" ? "发布服务响应超时" : "发布服务不可用";
        return jsonError(message, 503, requestId);
    }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
