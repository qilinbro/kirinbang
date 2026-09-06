"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { formatDateTime, platformName, statusLabel, statusTone } from "@/lib/content-status";

import { NodeDrawer } from "@/components/workflow/node-drawer";
import { useWorkflowTask } from "@/components/workflow/use-workflow-task";
import { WorkflowCanvas } from "@/components/workflow/workflow-canvas";
import { JOB_STATUS_TONE, JOB_TYPE_LABEL, NODE_STATE_META, deriveNodeStates, hasActiveWork, type NodeId } from "@/components/workflow/workflow-nodes";

/** Workflow 流水线视图：顶部任务信息 / 中间固定节点画布 / 右侧节点抽屉 / 底部运行日志 */
export default function WorkflowPage() {
    const params = useParams<{ id: string }>();
    const id = params.id;
    const { task, error, notice, busy, act } = useWorkflowTask(id);
    const [selected, setSelected] = useState<NodeId | null>(null);

    if (!task && !error) return <div className="page-content"><div className="empty-state">加载中…</div></div>;
    if (!task)
        return (
            <div className="page-content">
                {error ? <div className="error-box page-error">{error}</div> : null}
                <Link className="button" href="/creation">← 返回内容任务</Link>
            </div>
        );

    const states = deriveNodeStates(task);
    const running = hasActiveWork(task);

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">WORKFLOW · PIPELINE</p>
                    <h1>{task.title || task.topicText.slice(0, 40)}</h1>
                    <p>
                        <em className={"status-chip " + statusTone(task.status)}>{statusLabel(task.status)}</em>
                        {"  "}{(task.platforms || []).map(platformName).join(" / ")}
                        {task.persona ? ` · 数字人：${task.persona.name}` : ""}
                        {" · "}创建于 {formatDateTime(task.createdAt)}
                    </p>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                    <Link className="button" href={`/creation/${task.id}`}>经典视图</Link>
                    <Link className="button" href="/creation">← 列表</Link>
                </div>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}
            {running ? <div className="notice page-error">● 流水线运行中（{statusLabel(task.status)}），页面每 10 秒自动刷新</div> : null}

            <div className="panel" style={{ marginBottom: 16, padding: 12 }}>
                <WorkflowCanvas task={task} selected={selected} onSelect={(node) => setSelected(node)} />
                <p className="canvas-note" style={{ margin: "6px 2px 0" }}>点击节点查看参数与产物 · {NODE_STATE_META.WAITING.label}→{NODE_STATE_META.RUNNING.label}→{NODE_STATE_META.NEED_REVIEW.label}→{NODE_STATE_META.SUCCESS.label}，失败节点可直接重试</p>
            </div>

            <div className="two-col">
                <div className="panel wf-main">
                    <div className="panel-title">
                        <div>
                            <h2>运行日志</h2>
                            <p>流水线全部执行记录（文案/视频/发布）</p>
                        </div>
                        <span className="count-badge">{task.jobs.length} 条</span>
                    </div>
                    <div className="mini-list">
                        {task.jobs.length === 0 ? <div className="empty-state">暂无执行记录</div> : task.jobs.map((job) => (
                            <div key={job.id} className="mini-row">
                                <span className={"tone-dot " + (JOB_STATUS_TONE[job.status] || "gray")} />
                                <div className="mini-main">
                                    <strong>{JOB_TYPE_LABEL[job.type] || job.type} · {job.status}</strong>
                                    <small>{formatDateTime(job.createdAt)}{job.errorMessage ? ` · ${job.errorMessage.slice(0, 100)}` : ""}</small>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {selected ? (
                    <NodeDrawer node={selected} onClose={() => setSelected(null)} panelProps={{ task, busy, act }} />
                ) : (
                    <div className="panel wf-drawer">
                        <div className="empty-state">
                            <strong>节点详情</strong>
                            <span>点击画布中的节点，在此调整参数、触发执行、查看产物与历史记录</span>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
