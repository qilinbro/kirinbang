import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { getEnv } from "./env";

const aad = Buffer.from("kirinbang:social-account:v1");

function encryptionKey() {
    return Buffer.from(getEnv().CREDENTIALS_ENCRYPTION_KEY, "hex");
}

export function encryptJson(value: unknown) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
    cipher.setAAD(aad);
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
    return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptJson<T>(payload: string): T {
    const [ivValue, tagValue, ciphertextValue] = payload.split(".");
    if (!ivValue || !tagValue || !ciphertextValue) throw new Error("INVALID_CREDENTIAL_PAYLOAD");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivValue, "base64url"));
    decipher.setAAD(aad);
    decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
    const plaintext = Buffer.concat([decipher.update(Buffer.from(ciphertextValue, "base64url")), decipher.final()]).toString("utf8");
    return JSON.parse(plaintext) as T;
}
