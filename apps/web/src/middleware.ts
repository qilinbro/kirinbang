import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
    if (request.nextUrl.pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
        const origin = request.headers.get("origin");
        const allowedOrigin = process.env.APP_ORIGIN || request.nextUrl.origin;
        if (origin && origin !== allowedOrigin) return NextResponse.json({ error: { message: "跨站请求被拒绝" } }, { status: 403 });
    }

    const response = NextResponse.next();
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (process.env.NODE_ENV === "production") response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    if (request.nextUrl.pathname.startsWith("/api/")) response.headers.set("Cache-Control", "no-store");
    return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
