"use client";

import { useCallback, useEffect, useState } from "react";

import { type ApiEnvelope, formatDateTime, platformName, type ContentItem } from "@/lib/content-status";

const CANVAS_BASE = process.env.NEXT_PUBLIC_CANVAS_URL || "http://127.0.0.1:8090/canvas/";

const CANVAS_TABS = [
    { src: "/canvas/", label: "无限画布", hint: "节点式：选题 → 文案 → 图 → 视频" },
    { src: "/image/", label: "生图工作台", hint: "封面 / 样板间配图（gpt-image-2 / Seedream）" },
    { src: "/video/", label: "视频创作台", hint: "提示词直出房源视频（Seedance）" },
    { src: "/prompts/", label: "提示词库", hint: "卖房文案 / 口播模板" },
];

export default function CreationPage() {
    const [items, setItems] = useState<ContentItem[]>([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState(0);
    const [copied, setCopied] = useState("");

    const load = useCallback(async () => {
        setError("");
        try {
            const response = await fetch("/api/contents?page=1&pageSize=20");
            const payload = (await response.json().catch(() => null)) as ApiEnvelope<{ items?: ContentItem[] }> | null;
            if (!response.ok) throw new Error(payload?.error?.message || "读取内容失败");
            setItems((payload?.data?.items || []).filter((item) => item.versions && item.versions.length > 0 && item.body));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "读取内容失败");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    async function copyAll(item: ContentItem) {
        const version = item.versions?.[0];
        const hashtags = version?.output?.hashtags || [];
        const text = [version?.output?.title || item.title || "", version?.output?.body || item.body || "", hashtags.length ? hashtags.map((tag) => `#${tag}`).join(" ") : ""].filter(Boolean).join("\n\n");
        try {
            await navigator.clipboard.writeText(text);
            setCopied(item.id);
            window.setTimeout(() => setCopied(""), 2000);
        } catch {
            setError("复制失败，请手动选择文本");
        }
    }

    return (
        <div className="page-content wide">
            <div className="page-heading">
                <div>
                    <p className="kicker">PIPELINE · STEP 2</p>
                    <h1>文案 · 视频创作</h1>
                    <p>左侧查看 LLM 生成的文案成品，右侧进入无限画布完成配图与视频</p>
                </div>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}

            <div className="creation-layout">
                <div className="creation-results">
                    <div className="panel-title">
                        <div><h2>生成结果</h2><p>LLM 真实产物（标题/正文/话题）</p></div>
                    </div>
                    {loading ? <div className="empty-state"><strong>加载中…</strong></div> : items.length === 0 ? (
                        <div className="panel"><div className="empty-state"><strong>暂无生成结果</strong><span>先到选题库提交选题，生成完成后这里展示文案</span></div></div>
                    ) : (
                        <div className="result-list">
                            {items.map((item) => {
                                const version = item.versions?.[0];
                                const hashtags = version?.output?.hashtags || [];
                                return (
                                    <article key={item.id} className="panel result-card">
                                        <div className="result-head">
                                            <strong>{version?.output?.title || item.title || item.topic}</strong>
                                            <button className="button" onClick={() => copyAll(item)}>{copied === item.id ? "已复制 ✓" : "复制全文"}</button>
                                        </div>
                        <p className="result-body">{version?.output?.body || item.body}</p>
                                        {hashtags.length ? (
                                            <div className="hashtag-row">
                                                {hashtags.map((tag) => <span key={tag} className="hashtag">#{tag}</span>)}
                                            </div>
                                        ) : null}
                                        <small className="result-meta">{item.platforms.map(platformName).join(" / ")} · {formatDateTime(item.updatedAt)}</small>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="creation-canvas">
                    <div className="canvas-tabs">
                        {CANVAS_TABS.map((item, index) => (
                            <button key={item.src} type="button" className={tab === index ? "on" : ""} onClick={() => setTab(index)}>
                                <strong>{item.label}</strong>
                                <small>{item.hint}</small>
                            </button>
                        ))}
                    </div>
                    <div className="canvas-frame">
                        <iframe src={CANVAS_BASE.replace(/\/$/, "") + CANVAS_TABS[tab].src.replace(/^\//, "")} title="无限画布" />
                    </div>
                    <p className="canvas-note">渠道：runapi（GPT/生图）· 智谱（免费视觉）· 即梦 Seedream/Seedance；配置见画布「配置」页</p>
                </div>
            </div>
        </div>
    );
}
