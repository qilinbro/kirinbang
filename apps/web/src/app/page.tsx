import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";

export default async function HomePage() {
    redirect((await readSession()) ? "/accounts" : "/login");
}
