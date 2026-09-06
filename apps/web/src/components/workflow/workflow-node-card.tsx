"use client";

import { BarChart3, Lightbulb, PenLine, Scissors, Send, UserCheck, Users, Video } from "lucide-react";
import { memo } from "react";
import type { NodeProps } from "@xyflow/react";

import { NODE_STATE_META, type NodeState } from "./workflow-nodes";

const ICONS = { Lightbulb, PenLine, Video, Scissors, UserCheck, Send, BarChart3, Users } as const;
export type NodeIconName = keyof typeof ICONS;

export type WorkflowNodeData = {
    name: string;
    icon: NodeIconName;
    hint: string;
    state: NodeState;
    summary: string;
    selected?: boolean;
};

/** 统一节点卡：图标 / 名称 / 状态 / 摘要（占位节点虚线灰显） */
function NodeCardInner({ data }: NodeProps) {
    const node = data as unknown as WorkflowNodeData;
    const meta = NODE_STATE_META[node.state];
    const Icon = ICONS[node.icon] || Lightbulb;
    return (
        <div className={"wf-node" + (node.selected ? " selected" : "")} data-state={node.state}>
            <div className="wf-node-head">
                <span className="wf-node-icon">
                    <Icon size={16} strokeWidth={2} />
                </span>
                <strong>{node.name}</strong>
            </div>
            <em className={"status-chip " + meta.tone}>{node.state === "RUNNING" ? <i className="wf-spin" /> : null}{meta.label}</em>
            <p className="wf-node-summary" title={node.summary}>{node.summary}</p>
            <small className="wf-node-hint">{node.hint}</small>
        </div>
    );
}

export const WorkflowNodeCard = memo(NodeCardInner);
