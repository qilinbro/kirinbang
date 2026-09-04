import { NextResponse } from "next/server";

export function jsonError(message: string, status: number, requestId?: string) {
    return NextResponse.json({ error: { message, requestId } }, { status });
}

export function getRequestId(request: Request) {
    return request.headers.get("x-request-id") || crypto.randomUUID();
}

export function getClientIp(request: Request) {
    return request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
