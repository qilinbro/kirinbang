import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const [published, pendingReview, runningJobs, generating, accounts, personas, newLeads, activeLeads, upcoming, todayCreated] = await db.$transaction([
            db.contentTask.count({ where: { status: "PUBLISHED" } }),
            db.contentTask.count({ where: { status: "IN_REVIEW" } }),
            db.taskJob.count({ where: { status: { in: ["QUEUED", "RUNNING"] } } }),
            db.contentTask.count({ where: { status: { in: ["COPY_GENERATING", "VIDEO_GENERATING"] } } }),
            db.socialAccount.count({ where: { status: { not: "DISABLED" } } }),
            db.persona.count({ where: { status: "ACTIVE" } }),
            db.lead.count({ where: { status: "NEW" } }),
            db.lead.count({ where: { status: { in: ["NEW", "CONTACTED", "INTERESTED"] } } }),
            db.publishTask.findMany({ where: { scheduledAt: { gte: new Date() }, status: "PENDING" }, orderBy: { scheduledAt: "asc" }, take: 10, include: { contentTask: { select: { id: true, title: true, topicText: true } } } }),
            db.contentTask.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
        ]);
        return NextResponse.json({ data: { published, pendingReview, runningJobs, generating, accounts, personas, newLeads, activeLeads, upcoming, todayCreated } }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取控制台数据失败", 500, requestId);
    }
}
