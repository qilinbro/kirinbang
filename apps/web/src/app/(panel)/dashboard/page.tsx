"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/client";
import { formatDateTime, platformName, statusLabel, statusTone, type ContentTaskItem } from "@/lib/content-status";

type Summary = {
    published: number;
    pendingReview: number;
    runningJobs: number;
    generating: number;
    accounts: number;
    personas: number;
    newLeads: number;
    activeLeads: number;
    todayCreated: number;
    upcoming: Array<{ id: string; platform: string; scheduledAt: string; contentTask: { id: string; title?: string | null; topicText: string } }>;
};

export default function DashboardPage() {
    const [summary, setSummary] = useState<Summary | null>(null);
    const [recent, setRecent] = useState<ContentTaskItem[]>([]);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        try {
            const [summaryData, taskPage] = await Promise.all([
                api<Summary>("/api/dashboard/summary"),
                api<{ items: ContentTaskItem[] }>("/api/content-tasks?page=1&pageSize=8"),
            ]);
            setSummary(summaryData);
            setRecent(taskPage.items);
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "加载失败");
        }
    }, []);

    useEffect(() => {
        void load();
        const timer = window.setInterval(load, 30000);
        return () => window.clearInterval(timer);
    }, [load]);

    const generating = summary?.generating ?? 0;
    const steps = [
        { label: "选题", value: `${summary?.todayCreated ?? 0} 条今日新建`, href: "/topics", done: (summary?.todayCreated ?? 0) > 0 },
        { label: "创作", value: `${generating} 个生成中`, href: "/creation", done: generating === 0 },
        { label: "审核", value: `${summary?.pendingReview ?? 0} 个待审`, href: "/review", done: (summary?.pendingReview ?? 0) === 0 },
        { label: "发布", value: `${summary?.upcoming.length ?? 0} 个已排期`, href: "/publishing", done: (summary?.upcoming.length ?? 0) === 0 },
    ];

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">OVERVIEW</p>
                    <h1>总览</h1>
                    <p>内容从选题到发布、再到线索承接的实时状态</p>
                </div>
                <Link className="button" href="/topics">＋ 新建内容任务</Link>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}

            <div className="stat-grid">
                <div className="stat-card"><small>已发布</small><strong>{summary?.published ?? "—"}</strong><span>累计成功分发</span></div>
                <div className="stat-card"><small>生成任务中</small><strong>{summary?.generating ?? "—"}</strong><span>文案 / 视频队列 {summary ? `· ${summary.runningJobs} 个 job` : ""}</span></div>
                <div className="stat-card"><small>待审核</small><strong>{summary?.pendingReview ?? "—"}</strong><span>等待人工确认</span></div>
                <div className="stat-card"><small>活跃线索</small><strong>{summary?.activeLeads ?? "—"}</strong><span>{summary ? `新增 ${summary.newLeads} · 数字人 ${summary.personas} · 账号 ${summary.accounts}` : "客户中心"}</span></div>
            </div>

            <div className="panel pipeline-panel">
                <div className="panel-title"><h2>内容生产管线</h2></div>
                <div className="flow-steps">
                    {steps.map((step, index) => (
                        <div key={step.label} className="flow-step-wrap">
                            <Link href={step.href} className={"flow-step" + (step.done ? " done" : "")}>
                                <b>{index + 1}</b>
                                <strong>{step.label}</strong>
                                <small>{step.value}</small>
                            </Link>
                            {index < steps.length - 1 ? <i className="flow-line" /> : null}
                        </div>
                    ))}
                </div>
            </div>

            <div className="two-col">
                <div className="panel">
                    <div className="panel-title">
                        <div><h2>近期内容</h2><p>最近创建的内容任务与生产进度</p></div>
                        <Link className="count-badge" href="/creation">全部 →</Link>
                    </div>
                    <div className="mini-list">
                        {recent.length === 0 && !error ? (
                            <div className="empty-state"><strong>还没有内容任务</strong><span>从选题库开始，或直接新建内容任务</span></div>
                        ) : recent.map((item) => (
                            <Link key={item.id} className="mini-row" href={`/creation/${item.id}`}>
                                <span className={"tone-dot " + statusTone(item.status)} />
                                <div className="mini-main">
                                    <strong>{item.title || item.topicText.slice(0, 40)}</strong>
                                    <small>{(item.platforms || []).map(platformName).join(" / ") || "未设平台"} · {formatDateTime(item.updatedAt)}{item.persona ? ` · ${item.persona.name}` : ""}</small>
                                </div>
                                <em className={"status-chip " + statusTone(item.status)}>{statusLabel(item.status)}</em>
                            </Link>
                        ))}
                    </div>
                </div>

                <div className="panel">
                    <div className="panel-title">
                        <div><h2>即将发布</h2><p>到期由 publisher 引擎自动分发</p></div>
                        <Link className="count-badge" href="/publishing">发布计划 →</Link>
                    </div>
                    <div className="mini-list">
                        {(summary?.upcoming ?? []).length === 0 ? (
                            <div className="empty-state"><strong>暂无排期</strong><span>审核通过后即可安排发布时间</span></div>
                        ) : summary?.upcoming.map((item) => (
                            <div key={item.id} className="mini-row">
                                <span className="tone-dot green" />
                                <div className="mini-main">
                                    <strong>{item.contentTask?.title || item.contentTask?.topicText?.slice(0, 40)}</strong>
                                    <small>{platformName(item.platform)} · {formatDateTime(item.scheduledAt)}</small>
                                </div>
                                <em className="status-chip green">待发布</em>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
