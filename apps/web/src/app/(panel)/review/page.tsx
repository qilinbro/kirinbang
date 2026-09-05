"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { type ApiEnvelope, formatDateTime, platformName, type ContentItem } from "@/lib/content-status";

export default function ReviewPage() {
    const [items, setItems] = useState<ContentItem[]>([]);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setError("");
        try {
            const [ready, required] = await Promise.all([
                fetch("/api/contents?status=COPY_READY&pageSize=50"),
                fetch("/api/contents?status=REVIEW_REQUIRED&pageSize=50"),
            ]);
            const pick = async (response: Response) => {
                const payload = (await response.json().catch(() => null)) as ApiEnvelope<{ items?: ContentItem[] }> | null;
                if (!response.ok) throw new Error(payload?.error?.message || "读取审核队列失败");
                return payload.data?.items || [];
            };
            setItems([...(await pick(ready)), ...(await pick(required))]);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "读取审核队列失败");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    async function review(id: string, action: "approve" | "reject") {
        let reason = "";
        if (action === "reject") {
            reason = window.prompt("驳回原因（选填，将记入审计日志）：") || "";
        }
        setBusy(id + action);
        setError("");
        try {
            const response = await fetch(`/api/contents/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, reason: reason || undefined }) });
            const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
            if (!response.ok) throw new Error(payload?.error?.message || "操作失败");
            await load();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "操作失败");
        } finally {
            setBusy("");
        }
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">PIPELINE · STEP 3</p>
                    <h1>内容审核</h1>
                    <p>确认文案口径与房源信息后放行 · 合规红线：不得承诺升值/回报</p>
                </div>
                <span className="count-badge">{items.length} 条待审</span>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}

            {loading ? <div className="empty-state"><strong>加载中…</strong></div> : items.length === 0 ? (
                <div className="panel">
                    <div className="empty-state">
                        <strong>暂无待审核内容</strong>
                        <span>选题生成文案后会自动进入这里</span>
                        <Link className="button" href="/topics">去选题库</Link>
                    </div>
                </div>
            ) : (
                <div className="review-list">
                    {items.map((item) => {
                        const version = item.versions?.[0];
                        const hashtags = version?.output?.hashtags || [];
                        return (
                            <article key={item.id} className="panel review-card">
                                <div className="review-head">
                                    <strong>{version?.output?.title || item.title || item.topic}</strong>
                                    <small>{item.platforms.map(platformName).join(" / ")} · 生成于 {formatDateTime(item.updatedAt)}</small>
                                </div>
                                <p className="result-body">{version?.output?.body || item.body}</p>
                                {hashtags.length ? <div className="hashtag-row">{hashtags.map((tag) => <span key={tag} className="hashtag">#{tag}</span>)}</div> : null}
                                <p className="topic-excerpt">选题：{item.topic}</p>
                                <div className="review-actions">
                                    <button className="button primary" disabled={busy === item.id + "approve"} onClick={() => review(item.id, "approve")}>{busy === item.id + "approve" ? "处理中…" : "✓ 通过，进入排期"}</button>
                                    <button className="button danger" disabled={busy === item.id + "reject"} onClick={() => review(item.id, "reject")}>{busy === item.id + "reject" ? "处理中…" : "✗ 驳回修改"}</button>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
