import { z } from "zod";

export const harnessStatusSchema = z.object({
    state: z.enum(["stopped", "starting", "running", "stopping", "error"]),
    online: z.boolean(), installed: z.boolean(), active: z.boolean(),
    port: z.number().int().min(1).max(65535),
    startedAt: z.string().nullable(), message: z.string().nullable(),
});
export type HarnessStatus = z.infer<typeof harnessStatusSchema>;

export function getDeepSeekHarnessConfig(source: Partial<Record<string, string | undefined>> = process.env) {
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


/* ===== 直连 dsh 模式（与 harness-gateway 架构并存；gateway 未部署时由页面直连 :3080） ===== */
import * as fsSync from "fs";
import * as path from "path";

export type HarnessDirectConfig = {
    status: "configured" | "invalid" | "unconfigured";
    url: string | null;
    token?: string;
    fullUrl?: string;
};

const DIRECT_CONFIG_FILE = path.join(process.cwd(), "harness.config.json");

function parseDirect(value: string | undefined): Pick<HarnessDirectConfig, "status" | "url"> {
    if (!value?.trim()) return { status: "unconfigured", url: null };
    try {
        const url = new URL(value.trim());
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return { status: "invalid", url: null };
        return { status: "configured", url: value.trim() };
    } catch {
        return { status: "invalid", url: null };
    }
}

/** 读直连配置：env（DEEPSEEK_HARNESS_URL/TOKEN）优先，否则 harness.config.json */
export function getHarnessDirectConfig(): HarnessDirectConfig {
    const envUrl = process.env.DEEPSEEK_HARNESS_URL?.trim();
    if (envUrl) {
        const parsed = parseDirect(envUrl);
        const token = process.env.DEEPSEEK_HARNESS_TOKEN?.trim() || undefined;
        const base = parsed.url ? parsed.url.replace(/\/+$/, "") : "";
        return parsed.url ? { ...parsed, token, fullUrl: token ? `${base}/?token=${token}` : parsed.url } : parsed;
    }
    try {
        const saved = JSON.parse(fsSync.readFileSync(DIRECT_CONFIG_FILE, "utf-8")) as { url?: string; token?: string };
        const parsed = parseDirect(saved.url);
        const token = saved.token?.trim() || undefined;
        const savedBase = parsed.url ? parsed.url.replace(/\/+$/, "") : "";
        return parsed.url ? { ...parsed, token, fullUrl: token ? `${savedBase}/?token=${token}` : parsed.url } : parsed;
    } catch {
        return { status: "unconfigured", url: null };
    }
}

/** 保存直连配置（页面 PUT /api/harness 或 scripts/start-dsh.sh 写入） */
export function saveHarnessDirectConfig(input: { url: string; token?: string }) {
    const parsed = parseDirect(input.url);
    if (parsed.status !== "configured") throw new Error("服务地址无效");
    fsSync.writeFileSync(DIRECT_CONFIG_FILE, JSON.stringify({ url: parsed.url, token: input.token?.trim() || "", savedAt: new Date().toISOString() }, null, 2), "utf-8");
    return getHarnessDirectConfig();
}
