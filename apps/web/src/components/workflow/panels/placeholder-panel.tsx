"use client";

import type { NodeId } from "../workflow-nodes";

const PLACEHOLDER_COPY: Record<string, { title: string; description: string }> = {
    editing: {
        title: "视频剪辑（规划中）",
        description: "自动套用字幕、BGM、片头模板，按「知识分享」等模板成片。当前版本视频由数字人节点直接产出，无需剪辑即可发布；模板化剪辑将在后续版本接入。",
    },
    metrics: {
        title: "效果分析（规划中）",
        description: "发布后自动回采播放、点赞、评论、涨粉与私信转化，形成内容效果看板。数据回采链路（MetricSnapshot）已在数据模型中预留，待发布真机验证后上线。",
    },
};

/** 占位节点（视频剪辑 / 效果分析）：如实说明能力状态，不放假数据 */
export function PlaceholderPanel({ node }: { node: NodeId }) {
    const copy = PLACEHOLDER_COPY[node] || { title: "规划中", description: "该能力尚未上线。" };
    return (
        <div className="empty-state">
            <strong>{copy.title}</strong>
            <span style={{ textAlign: "left" }}>{copy.description}</span>
        </div>
    );
}
