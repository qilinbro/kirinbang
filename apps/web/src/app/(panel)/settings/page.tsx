"use client";

import { useEffect, useState } from "react";

type Health = { status: string; checks?: Record<string, string>; version?: string };

export default function SettingsPage() {
    const [health, setHealth] = useState<Health | null>(null);
    const [publisher, setPublisher] = useState<{ online?: boolean } | null>(null);
    const [error, setError] = useState("");

    useEffect(() => {
        (async () => {
            try {
                const [healthRes, publisherRes] = await Promise.all([fetch("/api/health"), fetch("/api/publisher/status")]);
                setHealth(healthRes.ok ? ((await healthRes.json().catch(() => null)) as Health | null) : null);
                setPublisher(publisherRes.ok ? ((await publisherRes.json().catch(() => null)) as { data?: { online?: boolean } } | null)?.data || {} : null);
            } catch (cause) {
                setError(cause instanceof Error ? cause.message : "读取服务状态失败");
            }
        })();
    }, []);

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">SYSTEM</p>
                    <h1>设置</h1>
                    <p>服务与生成后端状态（只读；生成渠道配置在无限画布「配置」页）</p>
                </div>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}

            <div className="two-col">
                <div className="panel">
                    <div className="panel-title"><div><h2>管理端服务</h2><p>apps/web（Next.js + PostgreSQL + Redis）</p></div></div>
                    <div className="status-strip">
                        <div><strong>{health?.status === "ok" ? "● 运行正常" : "● 异常"}</strong><small>{Object.entries(health?.checks || {}).map(([key, value]) => `${key}: ${value}`).join(" · ") || "—"}</small></div>
                        <span className="status-route">v{health?.version || "?"}</span>
                    </div>
                </div>
                <div className="panel">
                    <div className="panel-title"><div><h2>发布引擎</h2><p>services/publisher（小红书 / 视频号托管发布）</p></div></div>
                    <div className="status-strip">
                        <div><strong>{publisher?.online ? "● 在线" : "● 离线"}</strong><small>离线时发布与账号托管不可用</small></div>
                        <span className="status-route">:8600</span>
                    </div>
                </div>
            </div>

            <div className="panel">
                <div className="panel-title"><div><h2>生成渠道（画布配置页维护）</h2><p>http://localhost:8090/canvas/config</p></div></div>
                <div className="channel-summary">
                    <div><b>runapi</b><span>GPT 文案（gpt-5.5/5.6）+ 生图（gpt-image-2）</span></div>
                    <div><b>智谱</b><span>免费视觉 glm-4v-flash（房源图分析）</span></div>
                    <div><b>即梦 · 方舟</b><span>Seedream 生图（待账号开通）</span></div>
                    <div><b>即梦 Seedance</b><span>视频 2.0 / 1.0 Pro（经本地网关 :8610，待账号开通）</span></div>
                </div>
            </div>
        </div>
    );
}
