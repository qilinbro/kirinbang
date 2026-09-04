import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getRedis } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET() {
    const startedAt = Date.now();
    const checks: Record<string, string> = { app: "ok" };
    let healthy = true;
    try {
        await db.$queryRawUnsafe("SELECT 1");
        checks.postgres = "ok";
    } catch {
        checks.postgres = "failed";
        healthy = false;
    }
    try {
        await getRedis().ping();
        checks.redis = "ok";
    } catch {
        checks.redis = "failed";
        healthy = false;
    }
    return NextResponse.json({ status: healthy ? "ok" : "degraded", checks, version: "0.1.0", latencyMs: Date.now() - startedAt }, { status: healthy ? 200 : 503 });
}
