"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Bot } from "lucide-react";
import styles from "./app-shell.module.css";

import { api } from "@/lib/client";

type NavBadge = { review?: number; scheduled?: number; leads?: number };

const NAV: Array<{ group: string; items: Array<{ href: string; label: string; icon: ReactNode; badge?: keyof NavBadge }> }> = [
    { group: "", items: [{ href: "/dashboard", label: "总览", icon: "▦" }] },
    { group: "AI 工具", items: [{ href: "/deepseek-harness", label: "麒麟帮 AI 工作台", icon: <Bot size={18} aria-hidden="true" /> }] },
    { group: "生产流水线", items: [{ href: "/workflow", label: "流水线工作台", icon: "⛓" }] },
    {
        group: "内容中心",
        items: [
            { href: "/topics", label: "选题库", icon: "✦" },
            { href: "/creation", label: "内容任务", icon: "▤" },
            { href: "/review", label: "内容审核", icon: "☑", badge: "review" },
            { href: "/publishing", label: "定时发布", icon: "□", badge: "scheduled" },
        ],
    },
    { group: "获客", items: [{ href: "/personas", label: "数字人工厂", icon: "☺" }, { href: "/leads", label: "客户中心", icon: "◍", badge: "leads" }] },
    {
        group: "运营",
        items: [
            { href: "/accounts", label: "账号管理", icon: "◎" },
            { href: "/insights", label: "数据洞察", icon: "⌁" },
            { href: "/downloader", label: "视频下载", icon: "↓" },
        ],
    },
    { group: "系统", items: [{ href: "/settings", label: "设置", icon: "⚙" }] },
];

const PAGE_TITLES: Array<[string, string]> = [
    ["/deepseek-harness", "麒麟帮 AI 工作台"],
    ["/dashboard", "总览"],
    ["/topics", "选题库"],
    ["/creation", "内容任务"],
    ["/workflow", "生产流水线"],
    ["/review", "内容审核"],
    ["/publishing", "定时发布"],
    ["/personas", "数字人工厂"],
    ["/leads", "客户中心"],
    ["/accounts", "账号管理"],
    ["/insights", "数据洞察"],
    ["/downloader", "视频解析下载"],
    ["/settings", "设置"],
];

export function AppShell({ children, email, role }: { children: ReactNode; email: string; role: string }) {
    const pathname = usePathname();
    const router = useRouter();
    const [badge, setBadge] = useState<NavBadge>({});

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const summary = await api<{ pendingReview: number; newLeads: number; upcoming: unknown[] }>("/api/dashboard/summary");
                if (!cancelled) setBadge({ review: summary.pendingReview, scheduled: summary.upcoming.length, leads: summary.newLeads });
            } catch {
                /* 未登录或服务异常时由页面层处理，这里保持静默 */
            }
        };
        void load();
        const timer = window.setInterval(load, 30000);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, []);

    async function logout() {
        await fetch("/api/auth/logout", { method: "POST" });
        router.replace("/login");
        router.refresh();
    }

    const title = PAGE_TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1] || "内容获客系统";

    return (
        <div className={`app-shell ${styles.shell}`}>
            <aside className="sidebar">
                <div className="brand-row">
                    <div className="logo small-logo">麒</div>
                    <div>
                        <strong>麒麟帮</strong>
                        <small>内容获客系统</small>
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
                                    <Link key={item.href} className={active ? "active" : ""} href={item.href} aria-current={active ? "page" : undefined}>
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
                    <div className="service-hint"><i />内容生产 · 多平台分发 · 私域承接</div>
                </header>
                {children}
            </section>
        </div>
    );
}
