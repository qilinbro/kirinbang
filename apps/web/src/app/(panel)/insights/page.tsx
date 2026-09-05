"use client";

import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/client";
import { platformName, statusLabel, type ContentTaskItem } from "@/lib/content-status";

export default function InsightsPage() {
    const [items, setItems] = useState<ContentTaskItem[]>([]);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        try {
            const data = await api<{ items: ContentTaskItem[] }>("/api/content-tasks?page=1&pageSize=100");
            setItems(data.items);
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "加载失败");
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const total = items.length;
    const published = items.filter((item) => item.status === "PUBLISHED").length;
    const failed = items.filter((item) => item.status === "FAILED").length;
    const reviewed = items.filter((item) => ["APPROVED", "PUBLISHED"].includes(item.status)).length;
    const generating = items.filter((item) => ["COPY_GENERATING", "VIDEO_GENERATING"].includes(item.status)).length;

    const byStatus = Object.entries(
        items.reduce<Record<string, number>>((acc, item) => ({ ...acc, [item.status]: (acc[item.status] || 0) + 1 }), {}),
    ).sort((a, b) => b[1] - a[1]);
    const maxStatus = Math.max(1, ...byStatus.map(([, count]) => count));

    const platformCounter = new Map<string, number>();
    items.forEach((item) => (item.platforms || []).forEach((platform) => platformCounter.set(platform, (platformCounter.get(platform) || 0) + 1)));
    const maxPlatform = Math.max(1, ...platformCounter.values());

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">OPERATIONS</p>
                    <h1>数据洞察</h1>
                    <p>内容产能与流程转化 · 播放/互动明细待 MetricSnapshot 回采后上线</p>
                </div>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}

            <div className="stat-grid">
                <div className="stat-card"><small>内容任务</small><strong>{total}</strong><span>累计创建</span></div>
                <div className="stat-card"><small>已发布</small><strong>{published}</strong><span>成功分发</span></div>
                <div className="stat-card"><small>审核通过率</small><strong>{reviewed + published > 0 ? Math.round((published / Math.max(reviewed, 1)) * 100) : 0}%</strong><span>已发布 / 已通过</span></div>
                <div className="stat-card"><small>失败 / 生成中</small><strong>{failed} / {generating}</strong><span>需人工介入 {failed > 0 ? `${failed} 条` : "无"}</span></div>
            </div>

            <div className="two-col">
                <div className="panel">
                    <div className="panel-title"><div><h2>状态分布</h2><p>全部内容在管线中的位置</p></div></div>
                    <div className="bar-rows">
                        {byStatus.length === 0 ? <div className="empty-state">暂无数据</div> : byStatus.map(([status, count]) => (
                            <div key={status} className="bar-row">
                                <span>{statusLabel(status)}</span>
                                <div className="bar-track"><i style={{ width: `${Math.round((count / maxStatus) * 100)}%` }} /></div>
                                <b>{count}</b>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="panel">
                    <div className="panel-title"><div><h2>平台分布</h2><p>内容覆盖的目标平台</p></div></div>
                    <div className="bar-rows">
                        {platformCounter.size === 0 ? <div className="empty-state">暂无数据</div> : [...platformCounter.entries()].map(([id, count]) => (
                            <div key={id} className="bar-row">
                                <span>{platformName(id)}</span>
                                <div className="bar-track"><i style={{ width: `${Math.round((count / maxPlatform) * 100)}%` }} /></div>
                                <b>{count}</b>
                            </div>
                        ))}
                    </div>
                    <p className="canvas-note">播放/涨粉/互动明细看板待发布数据回采（MetricSnapshot）接入后上线</p>
                </div>
            </div>
        </div>
    );
}
