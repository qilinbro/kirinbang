import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { cookies } from "next/headers";

import type { UserRole } from "@prisma/client";

import { getEnv } from "./env";

const maxAge = 60 * 60 * 24 * 7;
type SessionPayload = JWTPayload & { email: string; role: UserRole };

function secretKey() {
    return new TextEncoder().encode(getEnv().AUTH_SECRET);
}

function useSecureCookies() {
    return new URL(getEnv().APP_ORIGIN).protocol === "https:";
}

export async function hashPassword(password: string) {
    return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, passwordHash: string) {
    return bcrypt.compare(password, passwordHash);
}

export async function createSessionToken(input: { id: string; email: string; role: UserRole }) {
    return new SignJWT({ email: input.email, role: input.role })
        .setProtectedHeader({ alg: "HS256", typ: "JWT" })
        .setSubject(input.id)
        .setIssuedAt()
        .setExpirationTime(String(maxAge) + "s")
        .sign(secretKey());
}

export async function setSessionCookie(token: string) {
    const store = await cookies();
    store.set(getEnv().AUTH_COOKIE_NAME, token, {
        httpOnly: true,
        secure: useSecureCookies(),
        sameSite: "lax",
        path: "/",
        maxAge,
    });
}

export async function clearSessionCookie() {
    const store = await cookies();
    store.set(getEnv().AUTH_COOKIE_NAME, "", { httpOnly: true, secure: useSecureCookies(), expires: new Date(0), sameSite: "lax", path: "/" });
}

export async function readSession() {
    const token = (await cookies()).get(getEnv().AUTH_COOKIE_NAME)?.value;
    if (!token) return null;
    try {
        const { payload } = await jwtVerify<SessionPayload>(token, secretKey(), { algorithms: ["HS256"] });
        if (!payload.sub || !payload.email || !payload.role) return null;
        return { id: payload.sub, email: payload.email, role: payload.role };
    } catch {
        return null;
    }
}

export async function requireSession() {
    const session = await readSession();
    if (!session) throw new Error("UNAUTHORIZED");
    return session;
}
