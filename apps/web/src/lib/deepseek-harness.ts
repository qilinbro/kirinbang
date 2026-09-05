import { z } from "zod";

export const harnessStatusSchema = z.object({
    state: z.enum(["stopped", "starting", "running", "stopping", "error"]),
    online: z.boolean(), installed: z.boolean(), active: z.boolean(),
    port: z.number().int().min(1).max(65535),
    startedAt: z.string().nullable(), message: z.string().nullable(),
});
export type HarnessStatus = z.infer<typeof harnessStatusSchema>;

export function getDeepSeekHarnessConfig(source: NodeJS.ProcessEnv = process.env) {
    const value = source.HARNESS_GATEWAY_URL?.trim();
    const token = source.HARNESS_INTERNAL_TOKEN?.trim();
    if (!value || !token) return null;
    const url = new URL(value);
    if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error("INVALID_HARNESS_CONFIG");
    return { url: url.origin, token };
}

export function isSameOrigin(request: Request, expected: string) {
    return request.headers.get("origin") === new URL(expected).origin && request.headers.get("sec-fetch-site") !== "cross-site";
}

export async function harnessFetch(endpoint: "/health" | "/start" | "/stop" | "/launch") {
    const config = getDeepSeekHarnessConfig();
    if (!config) throw new Error("HARNESS_NOT_CONFIGURED");
    const response = await fetch(`${config.url}${endpoint}`, {
        method: endpoint === "/health" ? "GET" : "POST",
        headers: { Authorization: `Bearer ${config.token}` },
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(endpoint === "/health" ? 6000 : 7000),
    });
    if (!response.ok) throw new Error("HARNESS_UNAVAILABLE");
    return response;
}
