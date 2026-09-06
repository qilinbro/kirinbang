"use client";

import { useMemo } from "react";
import { Background, ReactFlow, type Edge, type Node, type NodeTypes } from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { WorkflowNodeCard, type WorkflowNodeData } from "./workflow-node-card";
import { NODE_DEFS, deriveNodeStates, type NodeId, type WorkflowTask } from "./workflow-nodes";

const nodeTypes: NodeTypes = { workflow: WorkflowNodeCard };
const NODE_GAP = 210;

/** 固定线性流水线画布：锁定布局，仅支持查看与选中节点 */
export function WorkflowCanvas({ task, selected, onSelect }: { task: WorkflowTask; selected: NodeId | null; onSelect: (id: NodeId) => void }) {
    const states = useMemo(() => deriveNodeStates(task), [task]);

    const nodes: Node[] = useMemo(
        () =>
            NODE_DEFS.map((def, index) => ({
                id: def.id,
                type: "workflow",
                position: { x: index * NODE_GAP, y: 0 },
                draggable: false,
                selectable: true,
                data: { name: def.name, icon: def.icon, hint: def.hint, state: states[def.id].state, summary: states[def.id].summary, selected: selected === def.id } as unknown as Record<string, unknown>,
            })),
        [states, selected],
    );

    const edges: Edge[] = useMemo(
        () =>
            NODE_DEFS.slice(0, -1).map((def, index) => {
                const next = NODE_DEFS[index + 1];
                const active = states[next.id].state === "RUNNING" || states[next.id].state === "NEED_REVIEW";
                return { id: `${def.id}-${next.id}`, source: def.id, target: next.id, animated: active, style: { stroke: active ? "#4d7fc1" : "#c9cfda", strokeWidth: 2 } };
            }),
        [states],
    );

    return (
        <div className="workflow-wrap">
            <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodeClick={(_, node) => onSelect(node.id as NodeId)}
                fitView
                fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
                minZoom={0.4}
                maxZoom={1.4}
                nodesDraggable={false}
                nodesConnectable={false}
                edgesFocusable={false}
                deleteKeyCode={null}
                proOptions={{ hideAttribution: true }}
            >
                <Background gap={20} color="#e7eaf0" />
            </ReactFlow>
        </div>
    );
}
