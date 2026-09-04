import { NextResponse } from "next/server";

import { createSessionToken, setSessionCookie, verifyPassword } from "@/lib/auth";
import { db } from "@/lib/db";
import { getClientIp, getRequestId, jsonError } from "@/lib/http";
import { checkLoginRateLimit } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
    const requestId = getRequestId(request);
    const parsed = loginSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("邮箱或密码格式不正确", 400, requestId);
    const rateLimit = await checkLoginRateLimit(getClientIp(request), parsed.data.email);
    if (!rateLimit.allowed) return NextResponse.json({ error: { message: "登录尝试过于频繁", requestId } }, { status: 429, headers: { "Retry-After": String(Math.ceil((rateLimit.resetAt - Date.now()) / 1000)), "x-request-id": requestId } });
    const user = await db.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
    if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) return jsonError("邮箱或密码不正确", 401, requestId);
    const token = await createSessionToken({ id: user.id, email: user.email, role: user.role });
    await setSessionCookie(token);
    await db.auditLog.create({ data: { action: "LOGIN", entity: "User", entityId: user.id, userId: user.id, ip: getClientIp(request) } });
    return NextResponse.json({ data: { id: user.id, email: user.email, role: user.role } }, { headers: { "x-request-id": requestId } });
}
