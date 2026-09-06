"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { formatDateTime, platformName, statusLabel, statusTone, type ContentTaskItem, type PersonaItem } from "@/lib/content-status";
import { miniProgress } from "@/components/workflow/workflow-nodes";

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

/** 流水线工作台：创建任务即开一条流水线，全程在节点式视图内完成 */
export default function WorkflowListPage() {
    const router = useRouter();
    const [items, setItems] = useState<ContentTaskItem[]>([]);
    const [topics, setTopics] = useState<TopicOption[]>([]);
    const [personas, setPersonas] = useState<PersonaItem[]>([]);
    const [filter, setFilter] = useState("");
    const [topicText, setTopicText] = useState("");
    const [topicId, setTopicId] = useState("");
    const [personaId, setPersonaId] = useState("");
    const [platforms, setPlatforms] = useState<string[]>(["xiaohongshu"]);
    const [generateCopy, setGenerateCopy] = useState(true);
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
            const created = await api<{ id: string }>("/api/content-tasks", {
                method: "POST",
                body: jsonBody({ topicText: text, topicId: topicId || undefined, personaId: personaId || undefined, platforms, generateCopy }),
            });
            setError("");
            router.push(`/workflow/${created.id}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : "创建失败");
            setBusy(false);
        }
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">WORKFLOW · WORKBENCH</p>
                    <h1>生产流水线</h1>
                    <p>选题 → 文案 → 数字人视频 → 审核 → 发布 → 线索，一条流水线内完成全部操作</p>
                </div>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}

            <div className="panel create-panel">
                <div className="panel-title"><div><h2>新建流水线</h2><p>引用选题库或直接填写，创建后直接进入节点式操作视图</p></div></div>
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
                    <button className="button" disabled={busy} onClick={submit}>▶ 启动流水线</button>
                </div>
            </div>

            <div className="filter-row">
                {FILTERS.map((item) => (
                    <button key={item.id || "ALL"} type="button" className={"chip" + (filter === item.id ? " on" : "")} onClick={() => setFilter(item.id)}>{item.label}</button>
                ))}
                <span className="count-badge">{items.length} 条流水线</span>
            </div>

            <div className="topic-list">
                {items.length === 0 && !error ? (
                    <div className="panel"><div className="empty-state"><strong>暂无流水线</strong><span>在上方创建第一条</span></div></div>
                ) : items.map((item) => {
                    const progress = miniProgress(item);
                    return (
                        <Link key={item.id} className="panel topic-item" href={`/workflow/${item.id}`} style={{ display: "block" }}>
                            <div className="topic-item-head">
                                <em className={"status-chip " + statusTone(item.status)}>{statusLabel(item.status)}</em>
                                <div className="mini-main">
                                    <strong>{item.title || item.topicText.slice(0, 50)}</strong>
                                    <small>
                                        {(item.platforms || []).map(platformName).join(" / ") || "未设平台"}
                                        {item.persona ? ` · ${item.persona.name}` : ""}
                                        · {formatDateTime(item.updatedAt)}
                                    </small>
                                </div>
                                <span style={{ color: "#3f6cb0", fontSize: 12, fontWeight: 700 }}>进入 →</span>
                            </div>
                            <div className="wf-progress">
                                {progress.map((stage) => (
                                    <span key={stage.label} className="wf-progress-step">
                                        <i className={"tone-dot " + stage.tone} />
                                        {stage.label}
                                    </span>
                                ))}
                            </div>
                        </Link>
                    );
                })}
            </div>

            <p className="canvas-note" style={{ marginTop: 12 }}>
                流水线视图为全新操作入口（<Link href="/creation">经典内容任务</Link> 仍保留）。
            </p>
        </div>
    );
}
