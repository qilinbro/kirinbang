"use client";

import { useEffect, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { formatDateTime } from "@/lib/content-status";

import type { PanelProps } from "../workflow-nodes";

type PublisherAccount = { id: string; platform: string; nickname: string; uid?: string; status?: string };

function localDateTimeValue(date: Date) {
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 多平台发布节点：平台/托管账号/时间/封面 → publisher 引擎定时执行 */
export function PublishPanel({ task, busy, act }: PanelProps) {
    const [accounts, setAccounts] = useState<PublisherAccount[]>([]);
    const [platform, setPlatform] = useState(task.platforms[0] === "shipinhao" ? "shipinhao" : "xiaohongshu");
    const [accountId, setAccountId] = useState("");
    const [time, setTime] = useState(localDateTimeValue(new Date(Date.now() + 3600000)));
    const [coverUrl, setCoverUrl] = useState("");

    useEffect(() => {
        api<{ success: boolean; data: { items: PublisherAccount[] } }>("/api/publisher/accounts?pageSize=100")
            .then((payload) => setAccounts(payload?.data?.items || []))
            .catch(() => setAccounts([]));
    }, []);

    const readyVideo = task.videos.find((video) => video.status === "READY");
    const schedulable = ["VIDEO_READY", "IN_REVIEW", "APPROVED"].includes(task.status);
    const platformAccounts = accounts.filter((account) => account.platform === platform);

    const schedule = () => {
        if (!readyVideo) return;
        act("已加入发布计划", () =>
            api(`/api/content-tasks/${task.id}/publish-tasks`, {
                method: "POST",
                body: jsonBody({
                    platform,
                    publisherAccountId: accountId,
                    videoAssetId: readyVideo.id,
                    title: task.title || undefined,
                    body: task.body || undefined,
                    coverUrl: coverUrl.trim() || undefined,
                    scheduledAt: new Date(time).toISOString(),
                }),
            }));
    };

    return (
        <div>
            <div className="schedule-controls" style={{ gridTemplateColumns: "1fr 1fr" }}>
                <select className="account-select" value={platform} onChange={(event) => { setPlatform(event.target.value); setAccountId(""); }}>
                    <option value="xiaohongshu">小红书</option>
                    <option value="shipinhao">视频号</option>
                </select>
                <select className="account-select" value={accountId} onChange={(event) => setAccountId(event.target.value)}>
                    <option value="">选择托管账号…</option>
                    {platformAccounts.map((account) => <option key={account.id} value={account.id}>{account.nickname}</option>)}
                </select>
                <input className="account-select" type="datetime-local" value={time} onChange={(event) => setTime(event.target.value)} />
                <input className="account-select" type="text" placeholder="封面图 URL（视频号必填）" value={coverUrl} onChange={(event) => setCoverUrl(event.target.value)} />
            </div>
            {!readyVideo ? <p className="canvas-note">尚无就绪视频，无法排期</p> : null}
            {accounts.length === 0 ? <p className="canvas-note">未读取到托管账号，请先到「账号管理」扫码绑定</p> : null}
            {task.publishTasks.length > 0 ? (
                <div className="mini-list" style={{ marginTop: 10 }}>
                    {task.publishTasks.map((item) => (
                        <div key={item.id} className="mini-row">
                            <span className={"tone-dot " + (item.status === "PUBLISHED" ? "green" : item.status === "FAILED" ? "red" : "orange")} />
                            <div className="mini-main">
                                <strong>{item.platform === "xiaohongshu" ? "小红书" : "视频号"} · {item.status}</strong>
                                <small>计划 {formatDateTime(item.scheduledAt)}{item.error ? ` · ${item.error}` : ""}</small>
                            </div>
                        </div>
                    ))}
                </div>
            ) : null}
            <div className="wf-actions">
                <button className="primary-button" disabled={busy || !schedulable || !readyVideo || !accountId} onClick={schedule}>加入发布计划</button>
            </div>
        </div>
    );
}
