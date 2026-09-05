import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";
import { createLeadSchema } from "@/lib/validation";

export async function GET(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const url = new URL(request.url);
        const page = Math.max(Number(url.searchParams.get("page") || "1"), 1);
        const pageSize = Math.min(Math.max(Number(url.searchParams.get("pageSize") || "20"), 1), 100);
        const status = url.searchParams.get("status");
        const q = url.searchParams.get("q")?.trim();
        const where: Prisma.LeadWhereInput = {
            ...(status ? { status: status as Prisma.LeadWhereInput["status"] } : {}),
            ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }] } : {}),
        };
        const [items, total, byStatus] = await db.$transaction([
            db.lead.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { sourceContent: { select: { id: true, title: true } }, assignee: { select: { id: true, email: true } }, _count: { select: { conversations: true } } } }),
            db.lead.count({ where }),
            db.lead.groupBy({ by: ["status"], _count: true, orderBy: { status: "asc" } }),
        ]);
        return NextResponse.json({ data: { items, page, pageSize, total, byStatus } }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取线索失败", 500, requestId);
    }
}

export async function POST(request: Request) {
    const requestId = getRequestId(request);
    try {
        const session = await requireSession();
        const parsed = createLeadSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return jsonError("线索参数不正确", 400, requestId);
        const lead = await db.lead.create({ data: { ...parsed.data, assigneeId: parsed.data.assigneeId || session.id } });
        await db.auditLog.create({ data: { action: "LEAD_CREATED", entity: "Lead", entityId: lead.id, userId: session.id, detail: { name: lead.name } } });
        return NextResponse.json({ data: lead }, { status: 201, headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("创建线索失败", 500, requestId);
    }
}
