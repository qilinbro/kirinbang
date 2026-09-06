/**
 * Workflow 节点定义 + 状态推导
 *
 * 流程固定：选题 → 文案 → 数字人视频 → [剪辑·占位] → 人工审核 → 多平台发布 → [效果·占位] → 线索客户
 * 节点是业务步骤（不是技术 Agent）；状态由任务聚合数据推导，不单独落库。
 */
import type { PersonaItem } from "@/lib/content-status";

export type WorkflowTask = {
    id: string;
    topicText: string;
    title?: string | null;
    body?: string | null;
    status: string;
    platforms: string[];
    hashtags?: string[];
    createdAt: string;
    updatedAt: string;
    metadata?: Record<string, unknown> | null;
    persona: PersonaItem | null;
    topic: { id: string; title: string } | null;
    versions: Array<{ version: number; title?: string | null; body?: string | null; output?: Record<string, unknown> | null; createdAt?: string }>;
    jobs: Array<{ id: string; type: string; status: string; errorMessage?: string | null; createdAt: string }>;
    videos: Array<{ id: string; status: string; url?: string | null; prompt?: string | null; durationSec?: number | null; size?: string | null; error?: string | null; createdAt: string }>;
    publishTasks: Array<{ id: string; platform: string; publisherAccountId: string; scheduledAt: string; status: string; externalPublishId?: string | null; error?: string | null }>;
    leads: Array<{ id: string; name: string; status: string }>;
};

export type NodeId = "topic" | "copy" | "video" | "editing" | "review" | "publish" | "metrics" | "leads";

export type NodeState = "WAITING" | "RUNNING" | "SUCCESS" | "FAILED" | "NEED_REVIEW" | "DISABLED";

export const NODE_STATE_META: Record<NodeState, { label: string; tone: "gray" | "blue" | "green" | "red" | "orange" }> = {
    WAITING: { label: "等待", tone: "gray" },
    RUNNING: { label: "执行中", tone: "blue" },
    SUCCESS: { label: "完成", tone: "green" },
    FAILED: { label: "失败", tone: "red" },
    NEED_REVIEW: { label: "待人工确认", tone: "orange" },
    DISABLED: { label: "规划中", tone: "gray" },
};

export const NODE_DEFS: Array<{ id: NodeId; name: string; icon: string; hint: string; placeholder?: boolean }> = [
    { id: "topic", name: "选题", icon: "Lightbulb", hint: "内容主题与方向" },
    { id: "copy", name: "文案生成", icon: "PenLine", hint: "标题/正文/口播稿" },
    { id: "video", name: "数字人视频", icon: "Video", hint: "数字人形象 + 视频合成" },
    { id: "editing", name: "视频剪辑", icon: "Scissors", hint: "字幕/BGM/片头模板", placeholder: true },
    { id: "review", name: "人工审核", icon: "UserCheck", hint: "质量把关，通过后才可发布" },
    { id: "publish", name: "多平台发布", icon: "Send", hint: "定时分发到小红书/视频号" },
    { id: "metrics", name: "效果分析", icon: "BarChart3", hint: "播放/点赞/转化回采", placeholder: true },
    { id: "leads", name: "线索客户", icon: "Users", hint: "本条内容带来的私信与线索" },
];

function latestJob(task: WorkflowTask, type: string) {
    return task.jobs.find((job) => job.type === type) || null; // jobs 已按 createdAt desc 排序
}

function deriveCopyState(task: WorkflowTask): { state: NodeState; summary: string } {
    if (task.status === "COPY_GENERATING") return { state: "RUNNING", summary: "文案生成中…" };
    if (task.status === "FAILED" && latestJob(task, "COPY_GENERATION")?.status === "FAILED")
        return { state: "FAILED", summary: (latestJob(task, "COPY_GENERATION")?.errorMessage || "生成失败").slice(0, 40) };
    if (["COPY_READY", "VIDEO_GENERATING", "VIDEO_READY", "IN_REVIEW", "APPROVED", "PUBLISHED"].includes(task.status))
        return { state: "SUCCESS", summary: task.title ? task.title.slice(0, 24) : "文案已生成" };
    return { state: "WAITING", summary: "等待文案生成" };
}

function deriveVideoState(task: WorkflowTask): { state: NodeState; summary: string } {
    if (task.status === "VIDEO_GENERATING") return { state: "RUNNING", summary: "视频生成中…" };
    if (task.status === "FAILED" && latestJob(task, "VIDEO_GENERATION")?.status === "FAILED")
        return { state: "FAILED", summary: (latestJob(task, "VIDEO_GENERATION")?.errorMessage || "生成失败").slice(0, 40) };
    if (["VIDEO_READY", "IN_REVIEW", "APPROVED", "PUBLISHED"].includes(task.status)) {
        const ready = task.videos.filter((video) => video.status === "READY").length;
        return { state: "SUCCESS", summary: ready > 0 ? `${ready} 条视频就绪` : "视频已生成" };
    }
    return { state: "WAITING", summary: "文案就绪后生成" };
}

function deriveReviewState(task: WorkflowTask): { state: NodeState; summary: string } {
    if (task.status === "IN_REVIEW") return { state: "NEED_REVIEW", summary: "等待人工确认" };
    if (["APPROVED", "PUBLISHED"].includes(task.status)) return { state: "SUCCESS", summary: "已审核通过" };
    return { state: "WAITING", summary: "提交后人工把关" };
}

function derivePublishState(task: WorkflowTask): { state: NodeState; summary: string } {
    const items = task.publishTasks;
    if (items.length === 0) return { state: "WAITING", summary: "审核通过后排期" };
    if (items.some((item) => item.status === "FAILED")) return { state: "FAILED", summary: (items.find((item) => item.status === "FAILED")?.error || "发布失败").slice(0, 40) };
    if (items.some((item) => item.status === "PUBLISHING")) return { state: "RUNNING", summary: "正在发布…" };
    if (items.every((item) => item.status === "PUBLISHED")) return { state: "SUCCESS", summary: `已发布 ${items.length} 条` };
    return { state: "RUNNING", summary: `已排期 ${items.length} 条` }; // PENDING 等待到期
}

function deriveLeadsState(task: WorkflowTask): { state: NodeState; summary: string } {
    const count = task.leads.length;
    return count > 0 ? { state: "SUCCESS", summary: `${count} 条线索` } : { state: "WAITING", summary: "暂无线索" };
}

export function deriveNodeStates(task: WorkflowTask): Record<NodeId, { state: NodeState; summary: string }> {
    return {
        topic: { state: "SUCCESS", summary: (task.topic?.title || task.topicText).slice(0, 24) },
        copy: deriveCopyState(task),
        video: deriveVideoState(task),
        editing: { state: "DISABLED", summary: "模板剪辑（规划中）" },
        review: deriveReviewState(task),
        publish: derivePublishState(task),
        metrics: { state: "DISABLED", summary: "数据回采（规划中）" },
        leads: deriveLeadsState(task),
    };
}

/** 是否存在进行中的工作（决定是否继续轮询） */
export function hasActiveWork(task: WorkflowTask): boolean {
    return task.status === "COPY_GENERATING" || task.status === "VIDEO_GENERATING" || task.jobs.some((job) => job.status === "QUEUED" || job.status === "RUNNING");
}

/** 列表页轻量进度条：从任务状态 + 最近 job 推导 5 个关键节点的 tone（数据取自列表接口的浅 include） */
const STATUS_ORDER = ["DRAFT", "COPY_GENERATING", "COPY_READY", "VIDEO_GENERATING", "VIDEO_READY", "IN_REVIEW", "APPROVED", "PUBLISHED"];

export function miniProgress(item: { status: string; jobs?: Array<{ type: string; status: string }> }): Array<{ label: string; tone: "gray" | "green" | "orange" | "red" | "blue" }> {
    const failedType: number = item.status === "FAILED" ? (item.jobs?.[0]?.type === "COPY_GENERATION" ? 1 : item.jobs?.[0]?.type === "VIDEO_GENERATION" ? 2 : item.jobs?.[0]?.type === "PUBLISH" ? 4 : 1) : -1;
    const idx = STATUS_ORDER.indexOf(item.status);
    const done = (stage: number) => idx >= stage;
    return [
        { label: "选题", tone: "green" },
        { label: "文案", tone: failedType === 1 ? "red" : done(2) ? "green" : idx === 1 ? "blue" : "gray" },
        { label: "视频", tone: failedType === 2 ? "red" : done(4) ? "green" : idx === 3 ? "blue" : "gray" },
        { label: "审核", tone: failedType === 3 ? "red" : done(6) ? "green" : done(5) ? "orange" : "gray" },        { label: "发布", tone: failedType === 4 ? "red" : done(7) ? "green" : "gray" },
    ];
}

export const JOB_TYPE_LABEL: Record<string, string> = { COPY_GENERATION: "文案生成", VIDEO_GENERATION: "视频生成", PUBLISH: "发布", METRICS_COLLECTION: "数据回采" };
export const JOB_STATUS_TONE: Record<string, string> = { QUEUED: "gray", RUNNING: "blue", SUCCEEDED: "green", FAILED: "red", CANCELLED: "gray" };

/** 节点面板公共 props */
export type PanelProps = {
    task: WorkflowTask;
    busy: boolean;
    act: (label: string, fn: () => Promise<unknown>) => Promise<void>;
};
