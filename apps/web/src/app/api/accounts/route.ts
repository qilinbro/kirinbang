import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { encryptJson } from "@/lib/crypto";
import { getRequestId, jsonError } from "@/lib/http";
import { socialAccountSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const accounts = await db.socialAccount.findMany({ orderBy: [{ platform: "asc" }, { createdAt: "desc" }], select: { id: true, platform: true, accountName: true, externalId: true, status: true, lastSyncedAt: true, createdAt: true, updatedAt: true } });
        return NextResponse.json({ data: accounts }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取账号失败", 500, requestId);
    }
}

export async function POST(request: Request) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        if (session.role !== "ADMIN") return jsonError("没有权限管理账号", 403, requestId);
        const parsed = socialAccountSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("账号参数不正确", 400, requestId);
        const account = await db.socialAccount.create({ data: { platform: parsed.data.platform, accountName: parsed.data.accountName, externalId: parsed.data.externalId, credentialsCipher: parsed.data.credentials ? encryptJson(parsed.data.credentials) : null } });
        await db.auditLog.create({ data: { action: "SOCIAL_ACCOUNT_CREATED", entity: "SocialAccount", entityId: account.id, userId: session.id, detail: { platform: account.platform, accountName: account.accountName } } });
        return NextResponse.json({ data: { id: account.id, platform: account.platform, accountName: account.accountName, status: account.status } }, { status: 201, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        if (error instanceof Error && error.message.includes("Unique constraint")) return jsonError("该平台账号已经存在", 409, requestId);
        return jsonError("创建账号失败", 500, requestId);
    }
}
