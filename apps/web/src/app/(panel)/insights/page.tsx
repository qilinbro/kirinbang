"use client";

import { useEffect, useState } from "react";

import { type ApiEnvelope, STATUS_META, statusLabel, type ContentItem } from "@/lib/content-status";

export default function InsightsPage() {
    const [items, setItems] = useState<ContentItem[]>([]);
    const [accounts, setAccounts] = useState<number | null>(null);
    const [running, setRunning] = useState<number | null>(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const [contentsRes, summaryRes] = await Promise.all([fetch("/api/contents?page=1&pageSize=100"), fetch("/api/dashboard/summary")]);
                const contents = (await contentsRes.json().catch(() => null)) as ApiEnvelope<{ items?: ContentItem[] }> | null;
                const summary = (await summaryRes.json().catch(() => null)) as { data?: { accounts?: number; runningJobs?: number } } | null;
                if (cancelled) return;
                if (!contentsRes.ok) throw new Error(contents?.error?.message || "读取数据失败");
                setItems(contents.data?.items || []);
                setAccounts(summary?.data?.accounts ?? null);
                setRunning(summary?.data?.runningJobs ?? null);
            } catch (cause) {
                if (!cancelled) setError(cause instanceof Error ? cause.message : "读取数据失败");
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const total = items.length;
    const published = items.filter((item) => item.status === "PUBLISHED").length;
    const approved = items.filter((item) => ["APPROVED", "SCHEDULED", "PUBLISHING", "PUBLISHED"].includes(item.status)).length;
    const reviewed = items.filter((item) => item.status !== "GENERATING_COPY" && item.status !== "DRAFT" && item.status !== "FAILED").length;
    const failed = items.filter((item) => item.status === "FAILED").length;
    const passRate = reviewed > 0 ? Math.round((approved / reviewed) * 100) : 0;

    const byStatus = Object.keys(STATUS_META)
        .map((status) => ({ status, count: items.filter((item) => item.status === status).length }))
        .filter((row) => row.count > 0)
        .sort((a, b) => b.count - a.count);
    const maxCount = Math.max(1, ...byStatus.map((row) => row.count));

    const platformCounter = new Map<string, number>();
    items.forEach((item) => item.platforms.forEach((platform) => platformCounter.set(platform, (platformCounter.get(platform) || 0) + 1)));

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">OPERATIONS</p>
                    <h1>数据洞察</h1>
                    <p>内容产能与流程转化（真实数据聚合）</p>
                </div>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {loading ? <div className="empty-state"><strong>加载中…</strong></div> : null}

            {!loading && total === 0 ? (
                <div className="panel"><div className="empty-state"><strong>暂无数据</strong><span>创建内容后这里展示产能统计</span></div></div>
            ) : null}

            {!loading && total > 0 ? (
                <>
                    <div className="stat-grid">
                        <div className="stat-card"><small>累计内容</small><strong>{total}</strong><span>选题总数</span></div>
                        <div className="stat-card"><small>已发布</small><strong>{published}</strong><span>成功分发</span></div>
                        <div className="stat-card"><small>审核通过率</small><strong>{passRate}%</strong><span>通过/已审</span></div>
                        <div className="stat-card"><small>失败</small><strong>{failed}</strong><span>{running !== null ? `${running} 个任务运行中` : accounts !== null ? `${accounts} 个托管账号` : ""}</span></div>
                    </div>

                    <div className="two-col">
                        <div className="panel">
                            <div className="panel-title"><div><h2>状态分布</h2><p>全部内容在管线中的位置</p></div></div>
                            <div className="bar-rows">
                                {byStatus.map((row) => (
                                    <div key={row.status} className="bar-row">
                                        <span>{statusLabel(row.status)}</span>
                                        <div className="bar-track"><i style={{ width: `${Math.round((row.count / maxCount) * 100)}%` }} /></div>
                                        <b>{row.count}</b>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="panel">
                            <div className="panel-title"><div><h2>平台分布</h2><p>内容覆盖的目标平台</p></div></div>
                            <div className="bar-rows">
                                {[...platformCounter.entries()].map(([id, count]) => {
                                    const label = id === "xiaohongshu" ? "小红书" : id === "shipinhao" ? "视频号" : id;
                                    const max = Math.max(1, ...platformCounter.values());
                                    return (
                                        <div key={id} className="bar-row">
                                            <span>{label}</span>
                                            <div className="bar-track"><i style={{ width: `${Math.round((count / max) * 100)}%` }} /></div>
                                            <b>{count}</b>
                                        </div>
                                    );
                                })}
                            </div>
                            <p className="canvas-note">播放/涨粉明细看板待数据回采（MediaCrawler）接入后上线</p>
                        </div>
                    </div>
                </>
            ) : null}
        </div>
    );
}
