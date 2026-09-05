"use client";

import { STATUS_META, statusLabel } from "@/lib/content-status";
import { SAMPLE_CONTENTS } from "@/lib/sample-data";

export default function InsightsPage() {
    const items = SAMPLE_CONTENTS;
    const total = items.length;
    const published = items.filter((item) => item.status === "PUBLISHED").length;
    const approved = items.filter((item) => ["APPROVED", "SCHEDULED", "PUBLISHING", "PUBLISHED"].includes(item.status)).length;
    const passRate = Math.round((approved / total) * 100);

    const byStatus = Object.keys(STATUS_META)
        .map((status) => ({ status, count: status === "PUBLISHED" ? 12 : items.filter((item) => item.status === status).length }))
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
                    <p>内容产能与流程转化（空壳 · 示例数据）</p>
                </div>
            </div>

            <div className="stat-grid">
                <div className="stat-card"><small>累计内容</small><strong>{total + 8}</strong><span>选题总数</span></div>
                <div className="stat-card"><small>已发布</small><strong>12</strong><span>成功分发</span></div>
                <div className="stat-card"><small>审核通过率</small><strong>{passRate}%</strong><span>通过/已审</span></div>
                <div className="stat-card"><small>失败</small><strong>1</strong><span>2 个任务运行中</span></div>
            </div>

            <div className="two-col">
                <div className="panel">
                    <div className="panel-title"><div><h2>状态分布</h2><p>全部内容在管线中的位置（示例）</p></div></div>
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
                    <div className="panel-title"><div><h2>平台分布</h2><p>内容覆盖的目标平台（示例）</p></div></div>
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
        </div>
    );
}
