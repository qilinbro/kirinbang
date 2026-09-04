import type { NextConfig } from "next";
import path from "node:path";

const canvasOrigin = (process.env.CANVAS_ORIGIN || "http://127.0.0.1:3001").replace(/\/$/, "");

const nextConfig: NextConfig = {
    output: process.env.NEXT_DISABLE_STANDALONE === "1" ? undefined : "standalone",
    outputFileTracingRoot: path.resolve(process.cwd()),
    poweredByHeader: false,
    reactStrictMode: true,
    compress: true,
    async rewrites() {
        return [
            { source: "/canvas", destination: `${canvasOrigin}/canvas` },
            { source: "/canvas/:path*", destination: `${canvasOrigin}/canvas/:path*` },
        ];
    },
};

export default nextConfig;
