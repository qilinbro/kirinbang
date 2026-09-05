"use client";

import Link from "next/link";
import { useState } from "react";

import { platformName, statusLabel, statusTone } from "@/lib/content-status";
import { SAMPLE_CONTENTS, SAMPLE_TOPIC_POOL } from "@/lib/sample-data";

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
];

export default function TopicsPage() {
    const [topic, setTopic] = useState("");
    const [platforms, setPlatforms] = useState<string[]>(["xiaohongshu"]);
    const [filter, setFilter] = useState("");
    const [notice, setNotice] = useState("");

    const items = filter ? SAMPLE_CONTENTS.filter((item) => item.status === filter) : SAMPLE_CONTENTS;

    function togglePlatform(id: string) {
        setPlatforms((current) => (current.includes(id) ? (current.length > 1 ? current.filter((x) => x !== id) : current) : [...current, id]));
    }

    function submit() {
        if (topic.trim().length < 2) return;
        setTopic("");
        setNotice(`「${topic.trim().slice(0, 30)}…」已记录（空壳模式）：后端接入后，提交将触发 LLM 文案生成任务`);
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">PIPELINE · STEP 1</p>
                    <h1>选题库</h1>
                    <p>录入选题 → 触发 LLM 文案生成（空壳 · 示例数据）</p>
                </div>
            </div>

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
                    <button className="button" onClick={submit}>✦ 提交选题 → 生成文案</button>
                </div>
                <p className="canvas-note">选题灵感：{SAMPLE_TOPIC_POOL.slice(0, 3).join(" / ")}</p>
            </div>

            <div className="filter-row">
                {FILTERS.map((item) => (
                    <button key={item.id} type="button" className={"chip" + (filter === item.id ? " on" : "")} onClick={() => setFilter(item.id)}>{item.label}</button>
                ))}
                <span className="count-badge">{items.length} 条 · 示例</span>
            </div>

            <div className="topic-list">
                {items.map((item) => {
                    const generating = ["GENERATING_COPY", "GENERATING_ASSETS", "RENDERING"].includes(item.status);
                    return (
                        <div key={item.id} className="panel topic-item">
                            <div className="topic-item-head">
                                <span className={"status-chip " + statusTone(item.status)}>{statusLabel(item.status)}</span>
                                <div className="mini-main">
                                    <strong>{item.title || item.topic}</strong>
                                    <small>{item.platforms.map(platformName).join(" / ")} · {item.updatedAt}</small>
                                </div>
                                {["COPY_READY", "REVIEW_REQUIRED"].includes(item.status) ? <Link className="button" href="/review">去审核 →</Link> : null}
                            </div>
                            <p className="topic-excerpt">{item.topic}</p>
                            {generating ? <div className="progress-hint">● LLM 生成中…（示例状态）</div> : null}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
