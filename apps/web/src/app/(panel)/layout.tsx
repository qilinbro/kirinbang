import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { readSession } from "@/lib/auth";

export default async function PanelLayout({ children }: { children: ReactNode }) {
    const session = await readSession();
    if (!session) redirect("/login");
    return <AppShell email={session.email} role={session.role}>{children}</AppShell>;
}
