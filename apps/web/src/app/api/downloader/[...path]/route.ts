import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { downloaderFetch } from "@/lib/downloader";
import { getRequestId, jsonError } from "@/lib/http";

const allowed = [/^resolve$/, /^downloads$/, /^downloads\/[^/]+$/, /^downloads\/[^/]+\/file$/, /^settings$/, /^logins$/, /^logins\/[^/]+$/];
async function proxy(request: Request, context: { params: Promise<{ path: string[] }> }) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession(); const path = (await context.params).path.join("/");
        if (!allowed.some(pattern => pattern.test(path))) return jsonError("不允许访问该下载接口", 404, requestId);
        if ((path === "settings" && request.method === "PUT" || path === "logins") && session.role !== "ADMIN") return jsonError("仅管理员可以修改解析配置", 403, requestId);
        const response = await downloaderFetch(`/api/${path}`, { method: request.method, body: ["GET", "HEAD"].includes(request.method) ? undefined : await request.text(), headers: ["POST", "PUT"].includes(request.method) ? { "content-type": "application/json" } : undefined });
        const headers = new Headers(); headers.set("content-type", response.headers.get("content-type") || "application/json");
        const disposition = response.headers.get("content-disposition"); if (disposition) headers.set("content-disposition", disposition);
        return new NextResponse(response.body, { status: response.status, headers });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("视频下载服务不可用", 503, requestId);
    }
}
export const GET = proxy; export const POST = proxy; export const PUT = proxy;
