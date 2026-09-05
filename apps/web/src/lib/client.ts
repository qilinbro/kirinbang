"use client";

import type { ApiEnvelope } from "./content-status";

/** 面向后端 /api 的轻量 fetch 封装：统一 envelope 解包与错误信息 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body !== undefined && !headers.has("content-type")) headers.set("content-type", "application/json");
    const response = await fetch(path, { cache: "no-store", ...init, headers });
    const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
    if (!response.ok || !payload || payload.error) {
        throw new Error(payload?.error?.message || `请求失败（HTTP ${response.status}）`);
    }
    return payload.data as T;
}

export function jsonBody(value: unknown): string {
    return JSON.stringify(value);
}
