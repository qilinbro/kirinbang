"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { formatDateTime, platformName, statusLabel, statusTone, type ContentTaskItem } from "@/lib/content-status";

export default function ReviewPage() {
    const [items, setItems] = useState<ContentTaskItem[]>([]);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const data = await api<{ items: ContentTaskItem[] }>("/api/content-tasks?page=1&pageSize=100&status=IN_REVIEW");
            setItems(data.items);
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "加载失败");
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    async function review(item: ContentTaskItem, action: "approve" | "reject") {
        if (busy) return;
        setBusy(true);
        try {
            await api(`/api/content-tasks/${item.id}`, { method: "PATCH", body: jsonBody({ action }) });
            setNotice(`「${(item.title || item.topicText).slice(0, 24)}…」${action === "approve" ? "已通过，可安排发布" : "已驳回，回到草稿"}`);
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "操作失败");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">CONTENT · REVIEW</p>
                    <h1>内容审核</h1>
                    <p>确认文案口径与房源信息后放行 · 合规红线：不得承诺升值/回报</p>
                </div>
                <span className="count-badge">{items.length} 条待审</span>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}

            {items.length === 0 ? (
                <div className="panel">
                    <div className="empty-state">
                        <strong>暂无待审核内容</strong>
                        <span>内容任务提交审核后会进入这里</span>
                        <Link className="button" href="/creation">去内容任务</Link>
                    </div>
                </div>
            ) : (
                <div className="review-list">
                    {items.map((item) => {
                        const video = item.videos?.[0];
                        return (
                            <article key={item.id} className="panel review-card">
                                <div className="review-head">
                                    <strong>{item.title || item.topicText.slice(0, 40)}</strong>
                                    <small>
                                        {(item.platforms || []).map(platformName).join(" / ")} · {statusLabel(item.status)}
                                        {item.persona ? ` · 数字人：${item.persona.name}` : ""} · {formatDateTime(item.updatedAt)}
                                        {video ? ` · 视频：${video.status}` : ""}
                                    </small>
                                </div>
                                <p className="result-body">{item.body || "（暂无文案，仅视频送审）"}</p>
                                {item.hashtags?.length ? <div className="hashtag-row">{item.hashtags.map((tag) => <span key={tag} className="hashtag">#{tag}</span>)}</div> : null}
                                <p className="topic-excerpt">选题：{item.topicText}</p>
                                <div className="review-actions">
                                    <Link className="button" href={`/creation/${item.id}`}>查看详情</Link>
                                    <span style={{ flex: 1 }} />
                                    <button className="button" disabled={busy} onClick={() => review(item, "approve")}>✓ 通过，进入排期</button>
                                    <button className="button danger" disabled={busy} onClick={() => review(item, "reject")}>✗ 驳回修改</button>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
