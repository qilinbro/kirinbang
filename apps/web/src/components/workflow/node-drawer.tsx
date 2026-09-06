"use client";

import { useState } from "react";
import { X } from "lucide-react";

import { formatDateTime } from "@/lib/content-status";

import { CopyPanel } from "./panels/copy-panel";
import { LeadsPanel } from "./panels/leads-panel";
import { PlaceholderPanel } from "./panels/placeholder-panel";
import { PublishPanel } from "./panels/publish-panel";
import { ReviewPanel } from "./panels/review-panel";
import { TopicPanel } from "./panels/topic-panel";
import { VideoPanel } from "./panels/video-panel";
import { JOB_STATUS_TONE, JOB_TYPE_LABEL, NODE_DEFS, NODE_STATE_META, deriveNodeStates, type NodeId, type PanelProps } from "./workflow-nodes";

type DrawerTab = "config" | "output" | "history";

const TAB_LABEL: Record<DrawerTab, string> = { config: "配置", output: "输出", history: "执行记录" };

/** 节点对应执行的 JobType（执行记录 tab 过滤用） */
const NODE_JOB_TYPE: Partial<Record<NodeId, string>> = { copy: "COPY_GENERATION", video: "VIDEO_GENERATION", publish: "PUBLISH" };

export function NodeDrawer({ node, onClose, panelProps }: { node: NodeId; onClose: () => void; panelProps: PanelProps }) {
    const [tab, setTab] = useState<DrawerTab>("config");
    const def = NODE_DEFS.find((item) => item.id === node)!;
    const state = deriveNodeStates(panelProps.task)[node];
    const stateMeta = NODE_STATE_META[state.state];

    return (
        <div className="panel wf-drawer">
            <div className="wf-drawer-head">
                <div>
                    <h2>{def.name}</h2>
                    <p><em className={"status-chip " + stateMeta.tone}>{stateMeta.label}</em> {def.hint}</p>
                </div>
                <button className="table-button" onClick={onClose} aria-label="关闭"><X size={14} /></button>
            </div>
            <div className="wf-tabs">
                {(Object.keys(TAB_LABEL) as DrawerTab[]).map((key) => (
                    <button key={key} className={"chip" + (tab === key ? " on" : "")} onClick={() => setTab(key)}>{TAB_LABEL[key]}</button>
                ))}
            </div>
            <div className="wf-drawer-body">
                {tab === "config" ? <ConfigPanel node={node} panelProps={panelProps} /> : null}
                {tab === "output" ? <OutputPanel node={node} panelProps={panelProps} /> : null}
                {tab === "history" ? <HistoryPanel node={node} panelProps={panelProps} /> : null}
            </div>
        </div>
    );
}

function ConfigPanel({ node, panelProps }: { node: NodeId; panelProps: PanelProps }) {
    switch (node) {
        case "topic": return <TopicPanel {...panelProps} />;
        case "copy": return <CopyPanel {...panelProps} />;
        case "video": return <VideoPanel {...panelProps} />;
        case "review": return <ReviewPanel {...panelProps} />;
        case "publish": return <PublishPanel {...panelProps} />;
        case "leads": return <LeadsPanel {...panelProps} />;
        default: return <PlaceholderPanel node={node} />;
    }
}

function OutputPanel({ node, panelProps }: { node: NodeId; panelProps: PanelProps }) {
    const { task } = panelProps;
    if (node === "copy") {
        const last = task.versions[task.versions.length - 1];
        return (
            <div className="wf-output">
                <label className="field-label">标题</label>
                <p className="wf-text">{task.title || "（未生成）"}</p>
                <label className="field-label">正文 / 口播稿</label>
                <p className="wf-text pre">{task.body || "（未生成）"}</p>
                <label className="field-label">话题标签</label>
                <p className="wf-text">{(task.hashtags || []).join(" ") || "—"}</p>
                {last?.output && typeof last.output === "object" ? (
                    <>
                        <label className="field-label">Hook（最近版本）</label>
                        <p className="wf-text">{String((last.output as Record<string, unknown>).hook || "—")}</p>
                    </>
                ) : null}
                <p className="canvas-note">共 {task.versions.length} 个版本，最近 {formatDateTime(last?.createdAt)}</p>
            </div>
        );
    }
    if (node === "video") {
        return (
            <div className="wf-output">
                {task.videos.length === 0 ? <div className="empty-state">暂无视频</div> : task.videos.map((video) => (
                    <div key={video.id} className="wf-video-item">
                        <strong>{video.status === "READY" ? "就绪" : video.status === "FAILED" ? "失败" : "生成中"}{video.durationSec ? ` · ${video.durationSec}s` : ""}{video.size ? ` · ${video.size}` : ""}</strong>
                        <small>{formatDateTime(video.createdAt)}{video.error ? ` · ${video.error}` : ""}</small>
                        {video.url && video.status === "READY" ? <video controls preload="metadata" src={video.url} /> : null}
                    </div>
                ))}
            </div>
        );
    }
    if (node === "publish") {
        return (
            <div className="wf-output">
                {task.publishTasks.length === 0 ? <div className="empty-state">暂无发布记录</div> : task.publishTasks.map((item) => (
                    <div key={item.id} className="mini-row">
                        <span className={"tone-dot " + (item.status === "PUBLISHED" ? "green" : item.status === "FAILED" ? "red" : "orange")} />
                        <div className="mini-main">
                            <strong>{item.platform === "xiaohongshu" ? "小红书" : "视频号"} · {item.status}</strong>
                            <small>计划 {formatDateTime(item.scheduledAt)}{item.externalPublishId ? ` · 作品 ${item.externalPublishId}` : ""}{item.error ? ` · ${item.error}` : ""}</small>
                        </div>
                    </div>
                ))}
            </div>
        );
    }
    if (node === "leads") {
        return (
            <div className="wf-output">
                {task.leads.length === 0 ? <div className="empty-state">本内容暂未带来线索</div> : task.leads.map((lead) => (
                    <div key={lead.id} className="mini-row">
                        <span className="tone-dot blue" />
                        <div className="mini-main"><strong>{lead.name}</strong><small>{lead.status}</small></div>
                    </div>
                ))}
            </div>
        );
    }
    return <PlaceholderPanel node={node} />;
}

function HistoryPanel({ node, panelProps }: { node: NodeId; panelProps: PanelProps }) {
    const jobType = NODE_JOB_TYPE[node];
    const jobs = jobType ? panelProps.task.jobs.filter((job) => job.type === jobType) : [];
    return (
        <div className="mini-list">
            {jobs.length === 0 ? <div className="empty-state">暂无执行记录</div> : jobs.map((job) => (
                <div key={job.id} className="mini-row">
                    <span className={"tone-dot " + (JOB_STATUS_TONE[job.status] || "gray")} />
                    <div className="mini-main">
                        <strong>{JOB_TYPE_LABEL[job.type] || job.type} · {job.status}</strong>
                        <small>{formatDateTime(job.createdAt)}{job.errorMessage ? ` · ${job.errorMessage.slice(0, 120)}` : ""}</small>
                    </div>
                </div>
            ))}
        </div>
    );
}
