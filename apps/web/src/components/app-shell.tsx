"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

type NavBadge = { review?: number; scheduled?: number };

const NAV: Array<{ group: string; items: Array<{ href: string; label: string; icon: string; badge?: keyof NavBadge }> }> = [
    { group: "", items: [{ href: "/dashboard", label: "总览工作台", icon: "▦" }] },
    {
        group: "内容生产管线",
        items: [
            { href: "/topics", label: "① 选题库", icon: "✦" },
            { href: "/creation", label: "② 文案 · 视频创作", icon: "▤" },
            { href: "/review", label: "③ 内容审核", icon: "☑", badge: "review" },
            { href: "/publishing", label: "④ 定时发布", icon: "□", badge: "scheduled" },
        ],
    },
    {
        group: "运营",
        items: [
            { href: "/accounts", label: "账号管理", icon: "◎" },
            { href: "/insights", label: "数据洞察", icon: "⌁" },
        ],
    },
    { group: "系统", items: [{ href: "/settings", label: "设置", icon: "⚙" }] },
];

const PAGE_TITLES: Array<[string, string]> = [
    ["/dashboard", "总览工作台"],
    ["/topics", "选题库"],
    ["/creation", "文案 · 视频创作"],
    ["/review", "内容审核"],
    ["/publishing", "定时发布"],
    ["/accounts", "账号管理"],
    ["/insights", "数据洞察"],
    ["/settings", "设置"],
];

/** 空壳模式：徽标为示例值，后端接入后改为轮询 /api/dashboard/summary */
const SHELL_BADGE: NavBadge = { review: 1, scheduled: 3 };

export function AppShell({ children, email, role }: { children: ReactNode; email: string; role: string }) {
    const pathname = usePathname();
    const router = useRouter();
    const [badge] = useState<NavBadge>(SHELL_BADGE);

    async function logout() {
        await fetch("/api/auth/logout", { method: "POST" });
        router.replace("/login");
        router.refresh();
    }

    const title = PAGE_TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1] || "内容工作台";

    return (
        <div className="app-shell">
            <aside className="sidebar">
                <div className="brand-row">
                    <div className="logo small-logo">麒</div>
                    <div>
                        <strong>麒麟帮</strong>
                        <small>房产内容工作台</small>
                    </div>
                </div>
                {NAV.map((section, index) => (
                    <div key={index} className="nav-section">
                        {section.group ? <label className="nav-group-label">{section.group}</label> : null}
                        <nav>
                            {section.items.map((item) => {
                                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                                const count = item.badge ? badge[item.badge] || 0 : 0;
                                return (
                                    <Link key={item.href} className={active ? "active" : ""} href={item.href}>
                                        <span>{item.icon}</span>
                                        {item.label}
                                        {count > 0 ? <em className="nav-badge">{count}</em> : null}
                                    </Link>
                                );
                            })}
                        </nav>
                    </div>
                ))}
                <div className="sidebar-foot">
                    <small>当前用户 · {role}</small>
                    <strong>{email}</strong>
                    <button onClick={logout}>退出登录</button>
                </div>
            </aside>
            <section className="workspace-main">
                <header className="topbar">
                    <div>
                        <span>麒麟帮</span>
                        <b>{title}</b>
                    </div>
                    <div className="service-hint"><i />空壳模式 · 示例数据 · API 待接入</div>
                </header>
                {children}
            </section>
        </div>
    );
}
