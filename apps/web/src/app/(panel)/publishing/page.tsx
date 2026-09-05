"use client";

import { useCallback, useEffect, useState } from "react";

import { type ApiEnvelope, formatDateTime, platformName, statusLabel, statusTone, type ContentItem } from "@/lib/content-status";

type Summary = { upcoming: Array<{ id: string; platform: string; scheduledAt: string; status: string; content: { id: string; title?: string | null; topic: string } | null }> };

const PLATFORM_OPTIONS = [
    { id: "xiaohongshu", label: "小红书" },
    { id: "shipinhao", label: "视频号" },
];

function toLocalInput(date: Date) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function PublishingPage() {
    const [upcoming, setUpcoming] = useState<Summary["upcoming"]>([]);
    const [readyItems, setReadyItems] = useState<ContentItem[]>([]);
    const [selected, setSelected] = useState("");
    const [platform, setPlatform] = useState("xiaohongshu");
    const [when, setWhen] = useState(() => toLocalInput(new Date(Date.now() + 3600000)));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setError("");
        try {
            const [summaryRes, approvedRes, readyRes] = await Promise.all([
                fetch("/api/dashboard/summary"),
                fetch("/api/contents?status=APPROVED&pageSize=50"),
                fetch("/api/contents?status=COPY_READY&pageSize=50"),
            ]);
            const summary = (await summaryRes.json().catch(() => null)) as ApiEnvelope<Summary> | null;
            if (!summaryRes.ok || !summary?.data) throw new Error(summary?.error?.message || "读取排期失败");
            const pick = async (response: Response) => {
                const payload = (await response.json().catch(() => null)) as ApiEnvelope<{ items?: ContentItem[] }> | null;
                return payload?.data?.items || [];
            };
            setUpcoming(summary.data.upcoming || []);
            const pool = [...(await pick(approvedRes)), ...(await pick(readyRes))];
            setReadyItems(pool);
            setSelected((current) => (current && pool.some((item) => item.id === current) ? current : pool[0]?.id || ""));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "读取排期失败");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    async function schedule() {
        if (!selected) {
            setError("请选择要发布的内容（需先通过审核）");
            return;
        }
        const scheduledAt = new Date(when);
        if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
            setError("发布时间必须是未来时间");
            return;
        }
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const response = await fetch(`/api/contents/${selected}/schedules`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ platform, scheduledAt: scheduledAt.toISOString() }) });
            const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
            if (!response.ok) throw new Error(payload?.error?.message || "排期失败");
            setNotice(`已排期：${platformName(platform)} · ${formatDateTime(scheduledAt.toISOString())}，到期由 publisher 引擎分发`);
            await load();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "排期失败");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">PIPELINE · STEP 4</p>
                    <h1>定时发布</h1>
                    <p>审核通过的内容安排发布时间，到期由 publisher 引擎自动分发</p>
                </div>
                <span className="count-badge">{upcoming.length} 个待发布</span>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}

            <div className="panel schedule-form">
                <div className="panel-title"><div><h2>新建排期</h2><p>来源：已通过审核 / 文案就绪的内容</p></div></div>
                {loading ? <div className="empty-state"><strong>加载中…</strong></div> : readyItems.length === 0 ? (
                    <div className="empty-state"><strong>暂无可排期内容</strong><span>先在「内容审核」通过一条内容</span></div>
                ) : (
                    <div className="schedule-controls">
                        <select className="account-select" value={selected} onChange={(event) => setSelected(event.target.value)}>
                            {readyItems.map((item) => <option key={item.id} value={item.id}>{item.title || item.topic}（{statusLabel(item.status)}）</option>)}
                        </select>
                        <select className="account-select" value={platform} onChange={(event) => setPlatform(event.target.value)}>
                            {PLATFORM_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                        </select>
                        <input className="account-select" type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} />
                        <button className="button primary" disabled={busy} onClick={schedule}>{busy ? "提交中…" : "□ 加入发布计划"}</button>
                    </div>
                )}
            </div>

            <div className="panel">
                <div className="panel-title"><div><h2>发布计划</h2><p>即将执行的分发任务（真实数据）</p></div></div>
                {upcoming.length === 0 ? (
                    <div className="empty-state"><strong>暂无排期</strong><span>上方选择内容与时间创建第一条发布计划</span></div>
                ) : (
                    <div className="timeline">
                        {upcoming.map((item) => (
                            <div key={item.id} className="timeline-row">
                                <time>{formatDateTime(item.scheduledAt)}</time>
                                <i className="tone-dot green" />
                                <div className="mini-main">
                                    <strong>{item.content?.title || item.content?.topic || "内容"}</strong>
                                    <small>{platformName(item.platform)} · {statusLabel(item.status || "PENDING")}</small>
                                </div>
                                <em className="status-chip green">待发布</em>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
