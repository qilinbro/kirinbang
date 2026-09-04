"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";

const canvasUrl = process.env.NEXT_PUBLIC_CANVAS_URL || "http://127.0.0.1:8090/canvas/";

export function AppShell({ children, email, role }: { children: ReactNode; email: string; role: string }) {
    const pathname = usePathname();
    const router = useRouter();
    async function logout() { await fetch("/api/auth/logout", { method: "POST" }); router.replace("/login"); router.refresh(); }
    return <div className="app-shell"><aside className="sidebar"><a className="brand-row" href={canvasUrl}><div className="logo small-logo">麒</div><div><strong>麒麟帮</strong><small>内容工作台</small></div></a><nav><a href={canvasUrl}><span>⌘</span>无限画布</a><Link className={pathname.startsWith("/accounts") ? "active" : ""} href="/accounts"><span>◎</span>账号管理</Link></nav><div className="sidebar-foot"><small>当前用户 · {role}</small><strong>{email}</strong><button onClick={logout}>退出登录</button></div></aside><section className="workspace-main"><header className="topbar"><div><span>麒麟帮</span><b>{pathname.startsWith("/accounts") ? "账号管理" : "无限画布"}</b></div><div className="service-hint"><i></i>仅展示真实服务数据</div></header>{children}</section></div>;
}
