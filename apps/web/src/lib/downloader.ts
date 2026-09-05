import { getEnv } from "./env";

export function downloaderFetch(path: string, init?: RequestInit) {
    const env = getEnv();
    return fetch(env.DOWNLOADER_URL.replace(/\/$/, "") + path, {
        ...init, cache: "no-store", signal: init?.signal || AbortSignal.timeout(190000),
        headers: { accept: "application/json", ...(env.DOWNLOADER_INTERNAL_TOKEN ? { authorization: `Bearer ${env.DOWNLOADER_INTERNAL_TOKEN}` } : {}), ...init?.headers },
    });
}
