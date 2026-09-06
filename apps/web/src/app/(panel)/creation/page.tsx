"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { formatDateTime, platformName, statusLabel, statusTone, type ContentTaskItem, type PersonaItem } from "@/lib/content-status";

type TopicOption = { id: string; title: string; status: string };

const PLATFORM_OPTIONS = [
    { id: "xiaohongshu", label: "小红书" },
    { id: "shipinhao", label: "视频号" },
];

const FILTERS = [
    { id: "", label: "全部" },
    { id: "DRAFT", label: "草稿" },
    { id: "COPY_GENERATING", label: "文案生成中" },
    { id: "COPY_READY", label: "文案就绪" },
    { id: "VIDEO_GENERATING", label: "视频生成中" },
    { id: "VIDEO_READY", label: "视频就绪" },
    { id: "IN_REVIEW", label: "待审核" },
    { id: "APPROVED", label: "已通过" },
    { id: "PUBLISHED", label: "已发布" },
    { id: "FAILED", label: "失败" },
];

export default function CreationPage() {
    const [items, setItems] = useState<ContentTaskItem[]>([]);
    const [topics, setTopics] = useState<TopicOption[]>([]);
    const [personas, setPersonas] = useState<PersonaItem[]>([]);
    const [filter, setFilter] = useState("");
    const [topicText, setTopicText] = useState("");
    const [topicId, setTopicId] = useState("");
    const [personaId, setPersonaId] = useState("");
    const [platforms, setPlatforms] = useState<string[]>(["xiaohongshu"]);
    const [generateCopy, setGenerateCopy] = useState(true);
    const [showCanvas, setShowCanvas] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const [taskPage, topicPage, personaPage] = await Promise.all([
                api<{ items: ContentTaskItem[] }>("/api/content-tasks?page=1&pageSize=50" + (filter ? `&status=${filter}` : "")),
                api<{ items: TopicOption[] }>("/api/topics?status=OPEN&pageSize=100"),
                api<{ items: PersonaItem[] }>("/api/personas?status=ACTIVE&pageSize=100"),
            ]);
            setItems(taskPage.items);
            setTopics(topicPage.items);
            setPersonas(personaPage.items);
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "加载失败");
        }
    }, [filter]);

    useEffect(() => {
        void load();
    }, [load]);

    function togglePlatform(id: string) {
        setPlatforms((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
    }

    async function submit() {
        if (busy) return;
        const text = topicId ? topics.find((topic) => topic.id === topicId)?.title || topicText.trim() : topicText.trim();
        if (text.length < 2) {
            setError("请填写选题内容，或从选题库选择一条");
            return;
        }
        setBusy(true);
        try {
            await api("/api/content-tasks", {
                method: "POST",
                body: jsonBody({ topicText: text, topicId: topicId || undefined, personaId: personaId || undefined, platforms, generateCopy }),
            });
            setTopicText("");
            setTopicId("");
            setNotice(generateCopy ? "任务已创建，文案生成中…" : "任务已创建（草稿）");
            setError("");
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "创建失败");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">CONTENT · TASKS</p>
                    <h1>内容任务</h1>
                    <p>选题 → 文案 → 数字人视频 → 审核，一条任务走完生产管线</p>
                </div>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}

            <div className="panel create-panel">
                <div className="panel-title"><div><h2>新建内容任务</h2><p>引用选题库或直接填写，提交后自动进入文案生成</p></div></div>
                <div className="create-row" style={{ marginTop: 0, marginBottom: 10 }}>
                    <select className="account-select" value={topicId} onChange={(event) => setTopicId(event.target.value)} style={{ flex: 1 }}>
                        <option value="">✦ 不引用选题（自由输入）</option>
                        {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
                    </select>
                    <select className="account-select" value={personaId} onChange={(event) => setPersonaId(event.target.value)} style={{ flex: 1 }}>
                        <option value="">☺ 不指定数字人</option>
                        {personas.map((persona) => <option key={persona.id} value={persona.id}>{persona.name}{persona.industry ? ` · ${persona.industry}` : ""}</option>)}
                    </select>
                </div>
                {topicId ? null : (
                    <textarea className="topic-input" rows={3} placeholder="选题 / 房源描述：例如 XX小区三居室，突出采光和学区…" value={topicText} onChange={(event) => setTopicText(event.target.value)} />
                )}
                <div className="create-row">
                    <div className="platform-chips">
                        {PLATFORM_OPTIONS.map((option) => (
                            <button key={option.id} type="button" className={"chip" + (platforms.includes(option.id) ? " on" : "")} onClick={() => togglePlatform(option.id)}>{option.label}</button>
                        ))}
                    </div>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#526158" }}>
                        <input type="checkbox" checked={generateCopy} onChange={(event) => setGenerateCopy(event.target.checked)} />
                        立即生成文案
                    </label>
                    <button className="button" disabled={busy} onClick={submit}>✦ 创建任务</button>
                </div>
            </div>

            <div className="filter-row">
                {FILTERS.map((item) => (
                    <button key={item.id || "ALL"} type="button" className={"chip" + (filter === item.id ? " on" : "")} onClick={() => setFilter(item.id)}>{item.label}</button>
                ))}
                <span className="count-badge">{items.length} 条任务</span>
            </div>

            <div className="topic-list">
                {items.length === 0 && !error ? (
                    <div className="panel"><div className="empty-state"><strong>暂无内容任务</strong><span>在上方创建第一条任务</span></div></div>
                ) : items.map((item) => (
                    <Link key={item.id} className="panel topic-item" href={`/workflow/${item.id}`} style={{ display: "block" }}>
                        <div className="topic-item-head">
                            <em className={"status-chip " + statusTone(item.status)}>{statusLabel(item.status)}</em>
                            <div className="mini-main">
                                <strong>{item.title || item.topicText.slice(0, 50)}</strong>
                                <small>
                                    {(item.platforms || []).map(platformName).join(" / ") || "未设平台"}
                                    {item.persona ? ` · ${item.persona.name}` : ""}
                                    {item.videos?.length ? ` · 视频 ${item.videos.length}` : ""}
                                    · {formatDateTime(item.updatedAt)}
                                </small>
                            </div>
                            <span style={{ color: "#3f6cb0", fontSize: 12, fontWeight: 700 }}>流水线 →</span>
                        </div>
                        <p className="topic-excerpt">{item.topicText}</p>
                    </Link>
                ))}
            </div>

            <div className="panel" style={{ marginTop: 18 }}>
                <div className="panel-title">
                    <div><h2>创意画布（辅助工具）</h2><p>无限画布 :8090 · 用于人工构思与素材整理，非生产管线必经环节</p></div>
                    <button className="table-button" onClick={() => setShowCanvas((current) => !current)}>{showCanvas ? "收起" : "展开"}</button>
                </div>
                {showCanvas ? (
                    <div className="canvas-frame">
                        <iframe src={(process.env.NEXT_PUBLIC_CANVAS_URL || "http://127.0.0.1:8090") + "/canvas/"} title="创意画布" />
                    </div>
                ) : null}
            </div>
        </div>
    );
}
