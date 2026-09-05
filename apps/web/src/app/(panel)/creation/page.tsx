"use client";

import { useState } from "react";

import { platformName } from "@/lib/content-status";
import { SAMPLE_CONTENTS } from "@/lib/sample-data";

const CANVAS_BASE = process.env.NEXT_PUBLIC_CANVAS_URL || "http://127.0.0.1:8090/canvas/";

/** 创作工作台：当前为无限画布；规划切换 ComfyUI（见 docs/ui.md 变更记录），届时替换下面配置即可 */
const WORKBENCH_TABS = [
    { src: "/canvas/", label: "无限画布", hint: "节点式：选题 → 文案 → 图 → 视频" },
    { src: "/image/", label: "生图工作台", hint: "封面 / 样板间配图" },
    { src: "/video/", label: "视频创作台", hint: "提示词直出房源视频" },
    { src: "/prompts/", label: "提示词库", hint: "卖房文案 / 口播模板" },
];

export default function CreationPage() {
    const [tab, setTab] = useState(0);
    const [copied, setCopied] = useState("");
    const results = SAMPLE_CONTENTS.filter((item) => item.body && item.status !== "GENERATING_COPY");

    async function copyAll(id: string, title: string, body: string, hashtags: string[]) {
        const text = [title, body, hashtags.map((tag) => `#${tag}`).join(" ")].filter(Boolean).join("\n\n");
        try {
            await navigator.clipboard.writeText(text);
            setCopied(id);
            window.setTimeout(() => setCopied(""), 2000);
        } catch {
            /* 剪贴板不可用时忽略 */
        }
    }

    return (
        <div className="page-content wide">
            <div className="page-heading">
                <div>
                    <p className="kicker">PIPELINE · STEP 2</p>
                    <h1>文案 · 视频创作</h1>
                    <p>左侧查看文案成品（示例），右侧进入创作工作台完成配图与视频</p>
                </div>
            </div>

            <div className="creation-layout">
                <div className="creation-results">
                    <div className="panel-title">
                        <div><h2>生成结果</h2><p>示例文案 · API 接入后为 LLM 真实产物</p></div>
                    </div>
                    <div className="result-list">
                        {results.map((item) => (
                            <article key={item.id} className="panel result-card">
                                <div className="result-head">
                                    <strong>{item.title}</strong>
                                    <button className="button" onClick={() => copyAll(item.id, item.title, item.body, item.hashtags)}>{copied === item.id ? "已复制 ✓" : "复制全文"}</button>
                                </div>
                                <p className="result-body">{item.body}</p>
                                {item.hashtags.length ? (
                                    <div className="hashtag-row">
                                        {item.hashtags.map((tag) => <span key={tag} className="hashtag">#{tag}</span>)}
                                    </div>
                                ) : null}
                                <small className="result-meta">{item.platforms.map(platformName).join(" / ")} · {item.updatedAt}</small>
                            </article>
                        ))}
                    </div>
                </div>

                <div className="creation-canvas">
                    <div className="canvas-tabs">
                        {WORKBENCH_TABS.map((item, index) => (
                            <button key={item.src} type="button" className={tab === index ? "on" : ""} onClick={() => setTab(index)}>
                                <strong>{item.label}</strong>
                                <small>{item.hint}</small>
                            </button>
                        ))}
                    </div>
                    <div className="canvas-frame">
                        <iframe src={CANVAS_BASE.replace(/\/$/, "") + WORKBENCH_TABS[tab].src.replace(/^\//, "")} title="创作工作台" />
                    </div>
                    <p className="canvas-note">当前工作台：无限画布（:8090）· 规划切换为 ComfyUI 节点工作流 · 渠道配置见工作台「配置」页</p>
                </div>
            </div>
        </div>
    );
}
