"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { type ApiEnvelope, formatDateTime, platformName, statusLabel, statusTone, type ContentItem } from "@/lib/content-status";

const PLATFORM_OPTIONS = [
    { id: "xiaohongshu", label: "小红书" },
    { id: "shipinhao", label: "视频号" },
];

const FILTERS = [
    { id: "", label: "全部" },
    { id: "GENERATING_COPY", label: "生成中" },
    { id: "COPY_READY", label: "待审核" },
    { id: "APPROVED", label: "已通过" },
    { id: "SCHEDULED", label: "已排期" },
    { id: "PUBLISHED", label: "已发布" },
    { id: "FAILED", label: "失败" },
];

export default function TopicsPage() {
    const [items, setItems] = useState<ContentItem[]>([]);
    const [total, setTotal] = useState(0);
    const [filter, setFilter] = useState("");
    const [topic, setTopic] = useState("");
    const [platforms, setPlatforms] = useState<string[]>(["xiaohongshu"]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setError("");
        try {
            const query = new URLSearchParams({ page: "1", pageSize: "50" });
            if (filter) query.set("status", filter);
            const response = await fetch(`/api/contents?${query}`);
            const payload = (await response.json().catch(() => null)) as ApiEnvelope<{ items?: ContentItem[]; total?: number }> | null;
            if (!response.ok) throw new Error(payload?.error?.message || "读取选题失败");
            setItems(payload.data?.items || []);
            setTotal(payload.data?.total || 0);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "读取选题失败");
        } finally {
            setLoading(false);
        }
    }, [filter]);

    useEffect(() => {
        void load();
    }, [load]);

    // 有生成中的内容时轮询刷新
    useEffect(() => {
        if (!items.some((item) => ["GENERATING_COPY", "GENERATING_ASSETS", "RENDERING"].includes(item.status))) return;
        const timer = window.setInterval(load, 5000);
        return () => window.clearInterval(timer);
    }, [items, load]);

    function togglePlatform(id: string) {
        setPlatforms((current) => (current.includes(id) ? current.filter((x) => x !== id) : current.length < 1 ? [id] : [...current, id]));
    }

    async function submit() {
        const value = topic.trim();
        if (value.length < 2) {
            setError("选题至少 2 个字");
            return;
        }
        if (platforms.length === 0) {
            setError("至少选择一个平台");
            return;
        }
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const response = await fetch("/api/contents", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topic: value, platforms }) });
            const payload = (await response.json().catch(() => null)) as { data?: { job?: { id: string } }; error?: { message?: string } } | null;
            if (!response.ok || !payload?.data) throw new Error(payload?.error?.message || "创建失败");
            setTopic("");
            setNotice("选题已提交，LLM 正在生成文案（约 30~120 秒），可在下方查看进度");
            await load();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "创建失败");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">PIPELINE · STEP 1</p>
                    <h1>选题库</h1>
                    <p>录入选题即触发 LLM 文案生成（runapi gpt-5.5），生成完成后进入审核</p>
                </div>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}

            <div className="panel create-panel">
                <label className="field-label">房源或选题方向</label>
                <textarea className="topic-input" rows={3} placeholder="例如：XX小区南北通透三居室，突出采光和学区，目标客户为首次置业家庭" value={topic} onChange={(event) => setTopic(event.target.value)} />
                <div className="create-row">
                    <div className="platform-chips">
                        {PLATFORM_OPTIONS.map((option) => (
                            <button key={option.id} type="button" className={"chip" + (platforms.includes(option.id) ? " on" : "")} onClick={() => togglePlatform(option.id)}>{option.label}</button>
                        ))}
                    </div>
                    <button className="button primary" disabled={busy} onClick={submit}>{busy ? "提交中…" : "✦ 提交选题 → 生成文案"}</button>
                </div>
            </div>

            <div className="filter-row">
                {FILTERS.map((item) => (
                    <button key={item.id} type="button" className={"chip" + (filter === item.id ? " on" : "")} onClick={() => setFilter(item.id)}>{item.label}</button>
                ))}
                <span className="count-badge">{total} 条</span>
            </div>

            {loading ? <div className="empty-state"><strong>加载中…</strong></div> : items.length === 0 ? (
                <div className="panel"><div className="empty-state"><strong>暂无内容</strong><span>在上方录入第一条卖房选题，提交后自动生成文案</span></div></div>
            ) : (
                <div className="topic-list">
                    {items.map((item) => {
                        const generating = ["GENERATING_COPY", "GENERATING_ASSETS", "RENDERING"].includes(item.status);
                        const jobError = item.jobs?.[0]?.errorMessage;
                        return (
                            <div key={item.id} className="panel topic-item">
                                <div className="topic-item-head">
                                    <span className={"status-chip " + statusTone(item.status)}>{statusLabel(item.status)}</span>
                                    <div className="mini-main">
                                        <strong>{item.title || item.topic}</strong>
                                        <small>{item.platforms.map(platformName).join(" / ")} · 创建于 {formatDateTime(item.createdAt)}</small>
                                    </div>
                                    {item.status === "COPY_READY" || item.status === "REVIEW_REQUIRED" ? <Link className="button" href="/review">去审核 →</Link> : null}
                                </div>
                                <p className="topic-excerpt">{item.topic}</p>
                                {generating ? <div className="progress-hint">● LLM 生成中，自动刷新…</div> : null}
                                {item.status === "FAILED" && jobError ? <div className="error-box">{jobError}</div> : null}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
