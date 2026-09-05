import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { personaSchema } from "@/lib/validation";

export async function GET(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const url = new URL(request.url);
        const status = url.searchParams.get("status");
        const where: Prisma.PersonaWhereInput = status ? { status } : {};
        const items = await db.persona.findMany({ where, orderBy: { createdAt: "desc" }, include: { _count: { select: { tasks: true } } } });
        return NextResponse.json({ data: { items } }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取数字人失败", 500, requestId);
    }
}

export async function POST(request: Request) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const parsed = personaSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("数字人参数不正确", 400, requestId);
        const persona = await db.persona.create({ data: parsed.data });
        await db.auditLog.create({ data: { action: "PERSONA_CREATED", entity: "Persona", entityId: persona.id, userId: session.id, detail: { name: persona.name } } });
        return NextResponse.json({ data: persona }, { status: 201, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("创建数字人失败", 500, requestId);
    }
}
