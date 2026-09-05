"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { formatDateTime, platformName, statusLabel, statusTone, type ContentTaskItem, type PersonaItem } from "@/lib/content-status";

type TaskDetail = ContentTaskItem & {
    jobs: Array<{ id: string; type: string; status: string; errorMessage?: string | null; createdAt: string }>;
    videos: Array<{ id: string; status: string; url?: string | null; prompt?: string | null; durationSec?: number | null; size?: string | null; error?: string | null; createdAt: string }>;
    publishTasks: Array<{ id: string; platform: string; publisherAccountId: string; scheduledAt: string; status: string; externalPublishId?: string | null; error?: string | null }>;
    leads: Array<{ id: string; name: string; status: string }>;
    persona: PersonaItem | null;
};

type PublisherAccount = { id: string; platform: string; nickname: string; uid?: string; status?: string };

const PUBLISH_STATUS_LABEL: Record<string, string> = { PENDING: "待发布", PUBLISHING: "发布中", PUBLISHED: "已发布", FAILED: "失败", CANCELLED: "已取消" };
const VIDEO_STATUS_LABEL: Record<string, string> = { QUEUED: "排队中", GENERATING: "生成中", READY: "就绪", FAILED: "失败" };

function localDateTimeValue(date: Date) {
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function ContentTaskDetailPage() {
    const params = useParams<{ id: string }>();
    const id = params.id;
    const [task, setTask] = useState<TaskDetail | null>(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);

    const [titleDraft, setTitleDraft] = useState("");
    const [bodyDraft, setBodyDraft] = useState("");
    const [hashtagDraft, setHashtagDraft] = useState("");

    const [videoPrompt, setVideoPrompt] = useState("");
    const [videoSeconds, setVideoSeconds] = useState(5);
    const [accounts, setAccounts] = useState<PublisherAccount[]>([]);
    const [schedulePlatform, setSchedulePlatform] = useState("");
    const [scheduleAccount, setScheduleAccount] = useState("");
    const [scheduleTime, setScheduleTime] = useState(localDateTimeValue(new Date(Date.now() + 3600000)));
    const [coverUrl, setCoverUrl] = useState("");

    const load = useCallback(async () => {
        if (!id) return;
        try {
            const data = await api<TaskDetail>(`/api/content-tasks/${id}`);
            setTask(data);
            setTitleDraft(data.title || "");
            setBodyDraft(data.body || "");
            setHashtagDraft((data.hashtags || []).join(", "));
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "加载失败");
        }
    }, [id]);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        void load();
        const timer = window.setInterval(load, 10000);
        return () => window.clearInterval(timer);
    }, [load]);

    useEffect(() => {
        api<{ success: boolean; data: { items: PublisherAccount[] } }>("/api/publisher/accounts?pageSize=100")
            .then((payload) => setAccounts(payload?.data?.items || []))
            .catch(() => setAccounts([]));
    }, []);

    const readyVideo = useMemo(() => task?.videos.find((video) => video.status === "READY"), [task]);
    const generating = task?.status === "COPY_GENERATING" || task?.status === "VIDEO_GENERATING";

    useEffect(() => {
        if (!schedulePlatform && task?.platforms?.length) setSchedulePlatform(task.platforms[0]);
    }, [task, schedulePlatform]);

    async function act(label: string, fn: () => Promise<unknown>) {
        if (busy) return;
        setBusy(true);
        try {
            await fn();
            setNotice(label);
            setError("");
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "操作失败");
        } finally {
            setBusy(false);
        }
    }

    const saveCopy = () => act("文案已保存", () =>
        api(`/api/content-tasks/${id}`, {
            method: "PATCH",
            body: jsonBody({ title: titleDraft || undefined, body: bodyDraft, hashtags: hashtagDraft ? hashtagDraft.split(/[,，]/).map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean) : [] }),
        }));

    const regenerateCopy = () => act("已提交文案重新生成", () => api(`/api/content-tasks/${id}/generate-copy`, { method: "POST" }));

    const submitReview = () => act("已提交审核", () => api(`/api/content-tasks/${id}`, { method: "PATCH", body: jsonBody({ action: "submit-review" }) }));
    const approve = () => act("审核通过", () => api(`/api/content-tasks/${id}`, { method: "PATCH", body: jsonBody({ action: "approve" }) }));
    const reject = () => act("已驳回，回到草稿", () => api(`/api/content-tasks/${id}`, { method: "PATCH", body: jsonBody({ action: "reject" }) }));

    const generateVideo = () => act("已提交视频生成（数字人参考图" + (task?.persona ? `：${task.persona.name}` : "未设置") + "）", () =>
        api(`/api/content-tasks/${id}/generate-video`, {
            method: "POST",
            body: jsonBody({ prompt: videoPrompt.trim() || undefined, seconds: videoSeconds, size: "720x1280" }),
        }));

    const schedule = () => {
        if (!readyVideo) return;
        const when = new Date(scheduleTime);
        act("已加入发布计划", () =>
            api(`/api/content-tasks/${id}/publish-tasks`, {
                method: "POST",
                body: jsonBody({
                    platform: schedulePlatform,
                    publisherAccountId: scheduleAccount,
                    videoAssetId: readyVideo.id,
                    title: titleDraft || undefined,
                    body: bodyDraft || undefined,
                    coverUrl: coverUrl.trim() || undefined,
                    scheduledAt: when.toISOString(),
                }),
            }));
    };

    const platformAccounts = accounts.filter((account) => account.platform === schedulePlatform);

    if (!task && !error) return <div className="page-content"><div className="empty-state">加载中…</div></div>;
    if (!task) return <div className="page-content">{error ? <div className="error-box page-error">{error}</div> : null}<Link className="button" href="/creation">← 返回内容任务</Link></div>;

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">CONTENT · TASK</p>
                    <h1>{task.title || task.topicText.slice(0, 40)}</h1>
                    <p>
                        <em className={"status-chip " + statusTone(task.status)}>{statusLabel(task.status)}</em>
                        {"  "}
                        {(task.platforms || []).map(platformName).join(" / ")}
                        {task.persona ? ` · 数字人：${task.persona.name}` : ""}
                        {task.topic ? ` · 引用选题：${task.topic.title}` : ""}
                        {" · "}创建于 {formatDateTime(task.createdAt)}
                    </p>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Link className="button" href="/creation">← 列表</Link>
                    {["COPY_READY", "VIDEO_READY"].includes(task.status) ? <button className="button" disabled={busy} onClick={submitReview}>☑ 提交审核</button> : null}
                    {["COPY_READY", "VIDEO_READY", "IN_REVIEW"].includes(task.status) ? <button className="button" disabled={busy} onClick={approve}>✓ 审核通过</button> : null}
                    {["COPY_READY", "VIDEO_READY", "IN_REVIEW", "APPROVED"].includes(task.status) ? <button className="button danger" disabled={busy} onClick={reject}>✗ 驳回</button> : null}
                </div>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}
            {generating ? <div className="notice page-error">● 生产中：任务状态 {statusLabel(task.status)}，页面每 10 秒自动刷新</div> : null}

            <div className="two-col">
                <div className="panel" style={{ marginBottom: 16 }}>
                    <div className="panel-title">
                        <div><h2>① 文案</h2><p>LLM 生成后可人工修订；生成 {task.versions?.length || 0} 个版本</p></div>
                        <div style={{ display: "flex", gap: 6 }}>
                            {["DRAFT", "FAILED", "COPY_READY"].includes(task.status) ? <button className="table-button" disabled={busy} onClick={regenerateCopy}>重新生成</button> : null}
                            <button className="table-button" disabled={busy} onClick={saveCopy}>保存修订</button>
                        </div>
                    </div>
                    <label className="field-label">标题</label>
                    <input className="topic-input" value={titleDraft} onChange={(event) => setTitleDraft(event.target.value)} placeholder="（未生成）" />
                    <label className="field-label" style={{ marginTop: 10 }}>正文</label>
                    <textarea className="topic-input" rows={10} value={bodyDraft} onChange={(event) => setBodyDraft(event.target.value)} placeholder={task.status === "COPY_GENERATING" ? "文案生成中…" : "（未生成）"} />
                    <label className="field-label" style={{ marginTop: 10 }}>话题标签（逗号分隔）</label>
                    <input className="topic-input" value={hashtagDraft} onChange={(event) => setHashtagDraft(event.target.value)} placeholder="学区房, 三居室" />
                    {task.versions?.length ? (
                        <p className="canvas-note">最近版本：{formatDateTime(task.versions[task.versions.length - 1].createdAt)}{task.versions.length > 1 ? ` · 共 ${task.versions.length} 版` : ""}</p>
                    ) : null}
                </div>

                <div>
                    <div className="panel" style={{ marginBottom: 16 }}>
                        <div className="panel-title">
                            <div><h2>② 数字人视频</h2><p>{task.persona ? `使用 ${task.persona.name} 的参考图驱动口型` : "未指定数字人：以文案/提示词直接生成视频"}</p></div>
                            <button className="button" disabled={busy || generating} onClick={generateVideo}>▶ 生成视频</button>
                        </div>
                        <div className="create-row" style={{ marginTop: 0 }}>
                            <input className="topic-input" style={{ flex: 1 }} placeholder="视频提示词（可选，默认用文案正文）" value={videoPrompt} onChange={(event) => setVideoPrompt(event.target.value)} />
                            <select className="account-select" value={videoSeconds} onChange={(event) => setVideoSeconds(Number(event.target.value))} style={{ width: 110 }}>
                                {[3, 5, 8, 10, 15].map((value) => <option key={value} value={value}>{value} 秒</option>)}
                            </select>
                        </div>
                        <div className="mini-list" style={{ marginTop: 12 }}>
                            {task.videos.length === 0 ? (
                                <div className="empty-state"><strong>还没有视频</strong><span>文案就绪后点击「生成视频」，经 video-gateway（即梦 Seedance）产出</span></div>
                            ) : task.videos.map((video) => (
                                <div key={video.id} className="mini-row">
                                    <span className={"tone-dot " + (video.status === "READY" ? "green" : video.status === "FAILED" ? "red" : "purple")} />
                                    <div className="mini-main">
                                        <strong>{VIDEO_STATUS_LABEL[video.status] || video.status}{video.durationSec ? ` · ${video.durationSec}s` : ""}{video.size ? ` · ${video.size}` : ""}</strong>
                                        <small>{formatDateTime(video.createdAt)}{video.error ? ` · ${video.error}` : ""}</small>
                                        {video.url && video.status === "READY" ? (
                                            <video controls preload="metadata" src={video.url} style={{ width: "100%", maxWidth: 280, borderRadius: 6, marginTop: 6 }} />
                                        ) : null}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="panel">
                        <div className="panel-title">
                            <div><h2>③ 发布排期</h2><p>需视频就绪 + publisher 已绑定账号；到期自动分发</p></div>
                            <span className="count-badge">{task.publishTasks.length} 条发布记录</span>
                        </div>
                        <div className="schedule-controls" style={{ gridTemplateColumns: "1fr 1fr" }}>
                            <select className="account-select" value={schedulePlatform} onChange={(event) => { setSchedulePlatform(event.target.value); setScheduleAccount(""); }}>
                                <option value="xiaohongshu">小红书</option>
                                <option value="shipinhao">视频号</option>
                            </select>
                            <select className="account-select" value={scheduleAccount} onChange={(event) => setScheduleAccount(event.target.value)}>
                                <option value="">选择托管账号…</option>
                                {platformAccounts.map((account) => <option key={account.id} value={account.id}>{account.nickname}{account.status ? `（${account.status}）` : ""}</option>)}
                            </select>
                            <input className="account-select" type="datetime-local" value={scheduleTime} onChange={(event) => setScheduleTime(event.target.value)} />
                            <input className="account-select" type="text" placeholder="封面图 URL（视频号必填）" value={coverUrl} onChange={(event) => setCoverUrl(event.target.value)} />
                        </div>
                        <div style={{ marginTop: 10, display: "flex", justifyContent: "flex-end" }}>
                            <button className="button" disabled={busy || !readyVideo || !scheduleAccount} onClick={schedule}>□ 加入发布计划</button>
                        </div>
                        {!readyVideo ? <p className="canvas-note">尚无就绪视频，无法排期</p> : null}
                        {accounts.length === 0 ? <p className="canvas-note">未读取到 publisher 托管账号，请先到「账号管理」绑定</p> : null}
                        <div className="timeline">
                            {task.publishTasks.map((item) => (
                                <div key={item.id} className="timeline-row">
                                    <time>{formatDateTime(item.scheduledAt)}</time>
                                    <i className={"tone-dot " + (item.status === "PUBLISHED" ? "green" : item.status === "FAILED" ? "red" : "orange")} />
                                    <div className="mini-main">
                                        <strong>{platformName(item.platform)} · {PUBLISH_STATUS_LABEL[item.status] || item.status}</strong>
                                        <small>{item.error ? `错误：${item.error}` : item.externalPublishId ? `作品 ${item.externalPublishId}` : "由 publisher 引擎执行"}</small>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <div className="panel" style={{ marginTop: 16 }}>
                <div className="panel-title"><div><h2>任务记录与线索</h2><p>生成 job 执行历史与本条内容带来的客户线索</p></div></div>
                <div className="two-col">
                    <div className="mini-list">
                        {task.jobs.length === 0 ? <div className="empty-state">暂无 job</div> : task.jobs.map((job) => (
                            <div key={job.id} className="mini-row">
                                <span className={"tone-dot " + (job.status === "COMPLETED" ? "green" : job.status === "FAILED" ? "red" : "purple")} />
                                <div className="mini-main">
                                    <strong>{job.type === "COPY_GENERATION" ? "文案生成" : job.type === "VIDEO_GENERATION" ? "视频生成" : job.type === "PUBLISH" ? "发布" : job.type}</strong>
                                    <small>{job.status} · {formatDateTime(job.createdAt)}{job.errorMessage ? ` · ${job.errorMessage.slice(0, 80)}` : ""}</small>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="mini-list">
                        {task.leads.length === 0 ? <div className="empty-state">本内容暂无线索，可在「客户中心」关联录入</div> : task.leads.map((lead) => (
                            <Link key={lead.id} className="mini-row" href={`/leads/${lead.id}`}>
                                <span className="tone-dot blue" />
                                <div className="mini-main"><strong>{lead.name}</strong><small>{lead.status}</small></div>
                            </Link>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
