"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { formatDateTime, platformName } from "@/lib/content-status";

type TopicItem = {
    id: string;
    title: string;
    note?: string | null;
    platforms: string[];
    status: string;
    source?: string | null;
    createdAt: string;
    _count?: { tasks: number };
};

const PLATFORM_OPTIONS = [
    { id: "xiaohongshu", label: "小红书" },
    { id: "shipinhao", label: "视频号" },
];

const FILTERS = [
    { id: "OPEN", label: "待用" },
    { id: "USED", label: "已使用" },
    { id: "ARCHIVED", label: "已归档" },
    { id: "", label: "全部" },
];

export default function TopicsPage() {
    const [items, setItems] = useState<TopicItem[]>([]);
    const [filter, setFilter] = useState("OPEN");
    const [title, setTitle] = useState("");
    const [note, setNote] = useState("");
    const [platforms, setPlatforms] = useState<string[]>(["xiaohongshu"]);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const data = await api<{ items: TopicItem[] }>("/api/topics?pageSize=100" + (filter ? `&status=${filter}` : ""));
            setItems(data.items);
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
        if (title.trim().length < 2 || busy) return;
        setBusy(true);
        try {
            await api("/api/topics", { method: "POST", body: jsonBody({ title: title.trim(), note: note.trim() || undefined, platforms }) });
            setTitle("");
            setNote("");
            setFilter("OPEN");
            setNotice("选题已记录，可到「内容任务」基于该选题生成文案");
            setError("");
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "提交失败");
        } finally {
            setBusy(false);
        }
    }

    async function remove(id: string) {
        try {
            await api(`/api/topics/${id}`, { method: "DELETE" });
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "删除失败（有关联任务时不可删除，可改为归档）");
        }
    }

    async function archive(id: string) {
        try {
            await api(`/api/topics/${id}`, { method: "PATCH", body: jsonBody({ status: "ARCHIVED" }) });
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "操作失败");
        }
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">CONTENT · TOPICS</p>
                    <h1>选题库</h1>
                    <p>沉淀房源卖点与内容方向，供内容任务引用</p>
                </div>
                <Link className="button" href="/creation">去创建内容任务 →</Link>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}

            <div className="panel create-panel">
                <label className="field-label">新选题</label>
                <input
                    className="topic-input"
                    placeholder="例如：XX小区南北通透三居室，突出采光和学区"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                />
                <textarea
                    className="topic-input"
                    rows={2}
                    style={{ marginTop: 8 }}
                    placeholder="补充说明（可选）：目标客户、房源亮点、注意事项"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                />
                <div className="create-row">
                    <div className="platform-chips">
                        {PLATFORM_OPTIONS.map((option) => (
                            <button key={option.id} type="button" className={"chip" + (platforms.includes(option.id) ? " on" : "")} onClick={() => togglePlatform(option.id)}>{option.label}</button>
                        ))}
                    </div>
                    <button className="button" disabled={busy || title.trim().length < 2} onClick={submit}>✦ 记录选题</button>
                </div>
            </div>

            <div className="filter-row">
                {FILTERS.map((item) => (
                    <button key={item.id || "ALL"} type="button" className={"chip" + (filter === item.id ? " on" : "")} onClick={() => setFilter(item.id)}>{item.label}</button>
                ))}
                <span className="count-badge">{items.length} 条选题</span>
            </div>

            <div className="topic-list">
                {items.length === 0 && !error ? (
                    <div className="panel"><div className="empty-state"><strong>暂无选题</strong><span>在上方录入第一条选题</span></div></div>
                ) : items.map((item) => (
                    <div key={item.id} className="panel topic-item">
                        <div className="topic-item-head">
                            <em className={"status-chip " + (item.status === "OPEN" ? "green" : item.status === "USED" ? "orange" : "gray")}>{item.status === "OPEN" ? "待用" : item.status === "USED" ? "已使用" : "已归档"}</em>
                            <div className="mini-main">
                                <strong>{item.title}</strong>
                                <small>{(item.platforms || []).map(platformName).join(" / ") || "未设平台"} · {formatDateTime(item.createdAt)}{item._count?.tasks ? ` · ${item._count.tasks} 个内容任务` : ""}</small>
                            </div>
                            <div className="account-actions">
                                {item.status === "OPEN" ? <button className="table-button" onClick={() => archive(item.id)}>归档</button> : null}
                                <button className="danger-button" onClick={() => remove(item.id)}>删除</button>
                            </div>
                        </div>
                        {item.note ? <p className="topic-excerpt">{item.note}</p> : null}
                    </div>
                ))}
            </div>
        </div>
    );
}
