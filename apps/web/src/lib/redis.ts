import IORedis from "ioredis";

import { getEnv } from "./env";

const globalForRedis = globalThis as unknown as { redis?: IORedis };

export function getRedis() {
    if (!globalForRedis.redis) {
        globalForRedis.redis = new IORedis(getEnv().REDIS_URL, {
            maxRetriesPerRequest: null,
            enableReadyCheck: true,
            lazyConnect: true,
        });
    }
    return globalForRedis.redis;
}
