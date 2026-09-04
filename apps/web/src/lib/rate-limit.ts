import { createHash } from "node:crypto";

import { getRedis } from "./redis";

type RateLimitResult = { allowed: boolean; remaining: number; resetAt: number };

function keyFor(scope: string, identifier: string) {
    const digest = createHash("sha256").update(identifier).digest("hex");
    return "kb:rate:" + scope + ":" + digest;
}

async function consume(scope: string, identifier: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const key = keyFor(scope, identifier);
    const redis = getRedis();
    const count = Number(await redis.eval("local current = redis.call('incr', KEYS[1]); if current == 1 then redis.call('expire', KEYS[1], ARGV[1]); end; return current", 1, key, windowSeconds));
    const ttl = Math.max(await redis.ttl(key), 1);
    return { allowed: count <= limit, remaining: Math.max(limit - count, 0), resetAt: Date.now() + ttl * 1000 };
}

export async function checkLoginRateLimit(ip: string, email: string) {
    const [ipLimit, identityLimit] = await Promise.all([
        consume("login-ip", ip, 50, 15 * 60),
        consume("login-identity", email.toLowerCase(), 10, 15 * 60),
    ]);
    return {
        allowed: ipLimit.allowed && identityLimit.allowed,
        remaining: Math.min(ipLimit.remaining, identityLimit.remaining),
        resetAt: Math.max(ipLimit.resetAt, identityLimit.resetAt),
    };
}
