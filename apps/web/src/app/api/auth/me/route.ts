import { NextResponse } from "next/server";

import { readSession } from "@/lib/auth";
import { jsonError } from "@/lib/http";

export async function GET() {
    const session = await readSession();
    if (!session) return jsonError("未登录", 401);
    return NextResponse.json({ data: session });
}
