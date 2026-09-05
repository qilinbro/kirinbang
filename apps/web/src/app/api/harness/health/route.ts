import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { getDeepSeekHarnessConfig } from "@/lib/deepseek-harness";
import { getRequestId, jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** 探测 dsh 服务可用性（对配置地址发 HEAD/GET，返回状态与延迟） */
export async function GET(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const config = getDeepSeekHarnessConfig();
        if (!config.url) return NextResponse.json({ data: { ok: false, reason: "未配置" } }, { headers: { "x-request-id": requestId } });
        const started = Date.now();
        try {
            const response = await fetch(config.fullUrl || config.url, {
                redirect: "follow",
                signal: AbortSignal.timeout(8000),
                headers: { "user-agent": "kirinbang-healthcheck" },
            });
            return NextResponse.json(
                { data: { ok: response.ok || response.status === 401, status: response.status, latencyMs: Date.now() - started } },
                { headers: { "x-request-id": requestId } },
            );
        } catch (error) {
            return NextResponse.json(
                { data: { ok: false, reason: error instanceof Error && error.name === "TimeoutError" ? "超时" : "连接失败" } },
                { headers: { "x-request-id": requestId } },
            );
        }
    } catch {
        return jsonError("未登录", 401, requestId);
    }
}
