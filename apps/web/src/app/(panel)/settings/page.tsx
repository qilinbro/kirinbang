"use client";

import { useEffect, useState } from "react";

import { api } from "@/lib/client";

type Health = { status: string; checks: Record<string, string>; latencyMs?: number };

export default function SettingsPage() {
    const [health, setHealth] = useState<Health | null>(null);
    const [publisherOnline, setPublisherOnline] = useState<boolean | null>(null);

    useEffect(() => {
        api<Health>("/api/health").then(setHealth).catch(() => setHealth({ status: "degraded", checks: { app: "failed" } }));
        api<{ online: boolean }>("/api/publisher/status").then((data) => setPublisherOnline(data.online)).catch(() => setPublisherOnline(false));
    }, []);

    const ok = (value?: string) => value === "ok";
    const allOk = health ? Object.values(health.checks).every(ok) : false;

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">SYSTEM</p>
                    <h1>设置</h1>
                    <p>服务与生成后端实时状态</p>
                </div>
            </div>

            <div className="two-col">
                <div className="panel">
                    <div className="panel-title"><div><h2>管理端服务</h2><p>apps/web（Next.js + PostgreSQL + Redis/BullMQ）</p></div></div>
                    <div className="status-strip">
                        <div>
                            <strong>● {allOk ? "运行正常" : "部分异常"}</strong>
                            <small>{health ? Object.entries(health.checks).map(([key, value]) => `${key}: ${value}`).join(" · ") : "检测中…"}{health?.latencyMs != null ? ` · ${health.latencyMs}ms` : ""}</small>
                        </div>
                        <span className="status-route">:3000</span>
                    </div>
                </div>
                <div className="panel">
                    <div className="panel-title"><div><h2>发布引擎</h2><p>services/publisher（小红书 / 视频号托管发布）</p></div></div>
                    <div className="status-strip">
                        <div>
                            <strong>● {publisherOnline == null ? "检测中" : publisherOnline ? "在线" : "离线"}</strong>
                            <small>离线时发布排期与账号托管不可用</small>
                        </div>
                        <span className="status-route">:8600</span>
                    </div>
                </div>
            </div>

            <div className="panel">
                <div className="panel-title"><div><h2>生成链路</h2><p>文案 / 视频生成依赖的外部服务（密钥存服务端 .env，不入库）</p></div></div>
                <div className="channel-summary">
                    <div><b>LLM 文案</b><span>OpenAI 兼容接口（LLM_MODEL）· 由 worker copy-generation job 调用</span></div>
                    <div><b>视频生成</b><span>services/video-gateway（:8610）→ 即梦 Seedance（数字人参考图作 first_frame 驱动）</span></div>
                    <div><b>数字人口播</b><span>规划中：即梦 OmniHuman（单图+音频→口型视频），接入后替代 Seedance 降级链路</span></div>
                    <div><b>创意画布</b><span>integrations/infinite-canvas（:8090）· 辅助工具，不参与生产管线</span></div>
                </div>
            </div>
        </div>
    );
}
