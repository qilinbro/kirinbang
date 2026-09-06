"use client";

import { useState } from "react";

import { api, jsonBody } from "@/lib/client";

import type { PanelProps } from "../workflow-nodes";

/** 人工审核节点：预览视频与文案 → 通过 / 驳回（驳回回到草稿可重做） */
export function ReviewPanel({ task, busy, act }: PanelProps) {
    const [reason, setReason] = useState("");
    const readyVideo = task.videos.find((video) => video.status === "READY");
    const canSubmit = ["COPY_READY", "VIDEO_READY"].includes(task.status);
    const canApprove = ["COPY_READY", "VIDEO_READY", "IN_REVIEW"].includes(task.status);
    const canReject = ["COPY_READY", "VIDEO_READY", "IN_REVIEW", "APPROVED"].includes(task.status);

    return (
        <div>
            {readyVideo?.url ? <video className="wf-review-video" controls preload="metadata" src={readyVideo.url} /> : <p className="canvas-note">无就绪视频（可仅按文案审核）</p>}
            <label className="field-label" style={{ marginTop: 10 }}>送审文案</label>
            <p className="wf-text"><strong>{task.title || "（无标题）"}</strong></p>
            <p className="wf-text pre">{task.body || "（无正文）"}</p>
            <label className="field-label" style={{ marginTop: 10 }}>驳回原因（可选）</label>
            <input className="topic-input" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="例：开头钩子不够强" />
            <div className="wf-actions">
                <button className="button" disabled={busy || !canSubmit} onClick={() => act("已提交审核", () => api(`/api/content-tasks/${task.id}`, { method: "PATCH", body: jsonBody({ action: "submit-review" }) }))}>提交审核</button>
                <button className="primary-button" disabled={busy || !canApprove} onClick={() => act("审核通过", () => api(`/api/content-tasks/${task.id}`, { method: "PATCH", body: jsonBody({ action: "approve" }) }))}>✓ 通过</button>
                <button className="button danger" disabled={busy || !canReject} onClick={() => act("已驳回，回到草稿", () => api(`/api/content-tasks/${task.id}`, { method: "PATCH", body: jsonBody({ action: "reject", reason: reason.trim() || undefined }) }))}>✗ 驳回</button>
            </div>
            <p className="canvas-note">驳回后任务回到草稿，可调整参数重新生成文案或视频。</p>
        </div>
    );
}
