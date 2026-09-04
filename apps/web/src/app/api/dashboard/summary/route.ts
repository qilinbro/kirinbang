import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRequestId, jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const requestId = getRequestId(request);
    try {
        await requireSession();
        const [published, pendingReview, runningJobs, accounts, upcoming] = await db.$transaction([
            db.content.count({ where: { status: "PUBLISHED" } }),
            db.content.count({ where: { status: "REVIEW_REQUIRED" } }),
            db.taskJob.count({ where: { status: { in: ["QUEUED", "RUNNING"] } } }),
            db.socialAccount.count({ where: { status: { not: "DISABLED" } } }),
            db.publishSchedule.findMany({ where: { scheduledAt: { gte: new Date() }, status: "PENDING" }, orderBy: { scheduledAt: "asc" }, take: 10, include: { content: { select: { id: true, title: true, topic: true } } } }),
        ]);
        return NextResponse.json({ data: { published, pendingReview, runningJobs, accounts, upcoming } }, { headers: { "x-request-id": requestId } });
    } catch (error) {
        if (error instanceof Error && error.message === "UNAUTHORIZED") return jsonError("未登录", 401, requestId);
        return jsonError("读取控制台数据失败", 500, requestId);
    }
}
