import { NextRequest, NextResponse } from "next/server";

function normalizedOrigin(value: string | null) {
    if (!value) return null;
    try {
        const url = new URL(value);
        return {
            protocol: url.protocol.toLowerCase(),
            host: url.host.toLowerCase(),
            hostname: url.hostname.toLowerCase(),
            port: url.port || (url.protocol === "https:" ? "443" : "80"),
        };
    } catch {
        return null;
    }
}

function isLocalHostname(hostname: string) {
    const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, "");
    return normalized === "localhost" || normalized === "127.0.0.1" || normalized === "::1";
}

function firstHeaderValue(value: string | null) {
    return value?.split(",")[0]?.trim() || null;
}

function isAllowedOrigin(request: NextRequest) {
    const origin = normalizedOrigin(request.headers.get("origin"));
    if (!origin) return true;

    const configured = (process.env.APP_ORIGIN || "")
        .split(",")
        .map((value) => normalizedOrigin(value.trim()))
        .filter(Boolean);
    if (configured.some((value) => value?.protocol === origin.protocol && value.host === origin.host)) return true;

    const requestUrl = normalizedOrigin(request.url);
    if (!requestUrl) return false;
    const forwardedProtocol = firstHeaderValue(request.headers.get("x-forwarded-proto"));
    const requestProtocol = forwardedProtocol
        ? (forwardedProtocol.endsWith(":") ? forwardedProtocol : `${forwardedProtocol}:`).toLowerCase()
        : requestUrl.protocol;
    const requestHostValue = (
        firstHeaderValue(request.headers.get("x-forwarded-host"))
        || request.headers.get("host")
        || requestUrl.host
    ).toLowerCase();
    const requestHost = normalizedOrigin(`${requestProtocol}//${requestHostValue}`) || requestUrl;

    // Compare against the actual host header first. This remains correct when
    // Next normalizes loopback URLs internally or when Nginx terminates TLS.
    if (origin.protocol === requestHost.protocol && origin.host === requestHost.host) return true;

    // Local development commonly alternates between localhost and 127.0.0.1.
    // Treat those aliases as the same origin only on the same protocol/port.
    return requestHost.protocol === origin.protocol
        && requestHost.port === origin.port
        && isLocalHostname(requestHost.hostname)
        && isLocalHostname(origin.hostname);
}

export function middleware(request: NextRequest) {
    if (request.nextUrl.pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
        if (!isAllowedOrigin(request)) {
            return NextResponse.json({ error: { message: "跨站请求被拒绝" } }, { status: 403 });
        }
    }

    const response = NextResponse.next();
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (process.env.NODE_ENV === "production" && new URL(request.url).protocol === "https:") {
        response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    if (request.nextUrl.pathname.startsWith("/api/")) response.headers.set("Cache-Control", "no-store");
    return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
