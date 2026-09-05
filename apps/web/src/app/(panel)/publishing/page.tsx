"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { formatDateTime, platformName, type ContentTaskItem } from "@/lib/content-status";

type PublisherAccount = { id: string; platform: string; nickname: string; status?: string };

const PUBLISH_STATUS_LABEL: Record<string, string> = { PENDING: "待发布", PUBLISHING: "发布中", PUBLISHED: "已发布", FAILED: "失败", CANCELLED: "已取消" };

function localDateTimeValue(date: Date) {
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function PublishingPage() {
    const [tasks, setTasks] = useState<ContentTaskItem[]>([]);
    const [accounts, setAccounts] = useState<PublisherAccount[]>([]);
    const [selected, setSelected] = useState("");
    const [platform, setPlatform] = useState("xiaohongshu");
    const [accountId, setAccountId] = useState("");
    const [coverUrl, setCoverUrl] = useState("");
    const [scheduledAt, setScheduledAt] = useState(localDateTimeValue(new Date(Date.now() + 3600000)));
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const data = await api<{ items: ContentTaskItem[] }>("/api/content-tasks?page=1&pageSize=100");
            setTasks(data.items);
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "加载失败");
        }
    }, []);

    useEffect(() => {
        void load();
        const timer = window.setInterval(load, 30000);
        return () => window.clearInterval(timer);
    }, [load]);

    useEffect(() => {
        api<{ data: { items: PublisherAccount[] } }>("/api/publisher/accounts?pageSize=100")
            .then((payload) => setAccounts(payload?.data?.items || []))
            .catch(() => setAccounts([]));
    }, []);

    const publishable = useMemo(
        () => tasks.filter((task) => task.videos?.some((video) => video.status === "READY")),
        [tasks],
    );
    const scheduled = useMemo(
        () => tasks.flatMap((task) => (task.publishTasks || []).map((item) => ({ ...item, task }))).sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
        [tasks],
    );
    const selectedTask = publishable.find((task) => task.id === selected);
    const readyVideo = selectedTask?.videos?.find((video) => video.status === "READY");
    const platformAccounts = accounts.filter((account) => account.platform === platform);

    async function schedule() {
        if (!selectedTask || !readyVideo || busy) return;
        setBusy(true);
        try {
            await api(`/api/content-tasks/${selectedTask.id}/publish-tasks`, {
                method: "POST",
                body: jsonBody({
                    platform,
                    publisherAccountId: accountId,
                    videoAssetId: readyVideo.id,
                    title: selectedTask.title || undefined,
                    body: selectedTask.body || undefined,
                    coverUrl: coverUrl.trim() || undefined,
                    scheduledAt: new Date(scheduledAt).toISOString(),
                }),
            });
            setNotice(`已排期：${(selectedTask.title || selectedTask.topicText).slice(0, 24)}… · ${platformName(platform)} · ${formatDateTime(scheduledAt)}`);
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "排期失败");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">CONTENT · PUBLISH</p>
                    <h1>定时发布</h1>
                    <p>视频就绪的内容安排发布时间，到期由 publisher 引擎自动分发到小红书 / 视频号</p>
                </div>
                <span className="count-badge">{scheduled.filter((item) => item.status === "PENDING").length} 个待发布</span>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}

            <div className="panel schedule-form">
                <div className="panel-title"><div><h2>新建排期</h2><p>来源：视频就绪（READY）的内容任务{selectedTask?.status !== "APPROVED" ? " · 建议先审核通过再排期" : ""}</p></div></div>
                <div className="schedule-controls">
                    <select className="account-select" value={selected} onChange={(event) => setSelected(event.target.value)}>
                        <option value="">选择内容任务…</option>
                        {publishable.map((task) => <option key={task.id} value={task.id}>{task.title || task.topicText.slice(0, 30)}</option>)}
                    </select>
                    <select className="account-select" value={platform} onChange={(event) => { setPlatform(event.target.value); setAccountId(""); }}>
                        <option value="xiaohongshu">小红书</option>
                        <option value="shipinhao">视频号</option>
                    </select>
                    <select className="account-select" value={accountId} onChange={(event) => setAccountId(event.target.value)}>
                        <option value="">托管账号…</option>
                        {platformAccounts.map((account) => <option key={account.id} value={account.id}>{account.nickname}</option>)}
                    </select>
                    <input className="account-select" type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} />
                </div>
                <div className="schedule-controls" style={{ marginTop: 8 }}>
                    <input className="account-select" style={{ gridColumn: "1 / -1" }} type="text" placeholder="封面图 URL（视频号必填，建议竖版）" value={coverUrl} onChange={(event) => setCoverUrl(event.target.value)} />
                    <button className="button" style={{ gridColumn: "4" }} disabled={busy || !selectedTask || !accountId} onClick={schedule}>□ 加入发布计划</button>
                </div>
                {accounts.length === 0 ? <p className="canvas-note">未读取到托管账号：请先在「账号管理」扫码绑定小红书/视频号账号</p> : null}
            </div>

            <div className="panel">
                <div className="panel-title"><div><h2>发布计划</h2><p>全部发布任务 · 状态随 publisher 执行回写</p></div></div>
                <div className="timeline">
                    {scheduled.length === 0 ? (
                        <div className="empty-state"><strong>暂无发布任务</strong><span>排期后会显示在这里</span></div>
                    ) : scheduled.map((item) => (
                        <div key={item.id} className="timeline-row">
                            <time>{formatDateTime(item.scheduledAt)}</time>
                            <i className={"tone-dot " + (item.status === "PUBLISHED" ? "green" : item.status === "FAILED" ? "red" : item.status === "PENDING" ? "orange" : "purple")} />
                            <div className="mini-main">
                                <strong>{item.task.title || item.task.topicText.slice(0, 36)}</strong>
                                <small>
                                    {platformName(item.platform)}
                                    {item.error ? ` · 错误：${item.error.slice(0, 60)}` : item.externalPublishId ? ` · 作品 ${item.externalPublishId}` : ""}
                                    {" · "}<Link href={`/creation/${item.task.id}`}>查看任务</Link>
                                </small>
                            </div>
                            <em className={"status-chip " + (item.status === "PUBLISHED" ? "green" : item.status === "FAILED" ? "red" : item.status === "PENDING" ? "orange" : "purple")}>{PUBLISH_STATUS_LABEL[item.status] || item.status}</em>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
