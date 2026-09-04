import { hashPassword } from "../src/lib/auth";

async function main() {
    const password = process.argv[2];
    if (!password || password.length < 12) {
        console.error("Usage: npm run hash-password <password> (minimum 12 characters)");
        process.exit(1);
    }
    console.log(await hashPassword(password));
}

void main();
