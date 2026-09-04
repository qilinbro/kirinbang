import { getEnv } from "./env";

const allowedRoutes = [
    /^platforms$/,
    /^accounts$/,
    /^accounts\/login$/,
    /^accounts\/login\/[^/]+$/,
    /^accounts\/[^/]+$/,
    /^accounts\/[^/]+\/(check|dashboard|works|comments)$/,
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
