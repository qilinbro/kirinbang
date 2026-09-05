import { getEnv } from "./env";

const allowedRoutes = [
    /^platforms$/,
    /^account-groups$/,
    /^account-groups\/[^/]+$/,
    /^accounts$/,
    /^accounts\/login$/,
    /^accounts\/login\/[^/]+$/,
    /^accounts\/bulk-(group|check)$/,
    /^accounts\/bulk$/,
    /^accounts\/[^/]+$/,
    /^accounts\/[^/]+\/(check|dashboard|statistics|works|comments|egress-ip)$/,
    /^accounts\/[^/]+\/works\/[^/]+\/(like|collect)$/,
    /^proxy\/check$/,
    /^interact$/,
    /^proxies$/,
    /^proxies\/[^/]+$/,
    /^proxies\/[^/]+\/test$/,
    /^accounts\/[^/]+\/proxy$/,
    /^xhs\/topics$/,
    /^sph\/mix-list$/,
    /^publish\/(video|image)$/,
];

export function isAllowedPublisherRoute(path: string) {
    return allowedRoutes.some((pattern) => pattern.test(path));
}

export async function publisherFetch(path: string, init?: RequestInit) {
    const baseUrl = getEnv().PUBLISHER_URL.replace(/\/$/, "");
    return fetch(baseUrl + path, {
        ...init,
        cache: "no-store",
        signal: init?.signal || AbortSignal.timeout(190000),
        headers: { accept: "application/json", ...(getEnv().PUBLISHER_INTERNAL_TOKEN ? { authorization: `Bearer ${getEnv().PUBLISHER_INTERNAL_TOKEN}` } : {}), ...init?.headers },
    });
}
