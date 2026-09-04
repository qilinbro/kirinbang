import { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

async function main() {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password || password.length < 12) throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD (minimum 12 characters) are required");
    const passwordHash = await bcrypt.hash(password, 12);
    await db.user.upsert({ where: { email }, update: { passwordHash, role: UserRole.ADMIN }, create: { email, passwordHash, role: UserRole.ADMIN } });
    console.log("Admin user initialized: " + email);
}

main().finally(() => db.$disconnect());
