/** 内容状态 → UI 展示（客户端组件共用） */

export type ContentStatus =
    | "DRAFT"
    | "GENERATING_COPY"
    | "COPY_READY"
    | "GENERATING_ASSETS"
    | "RENDERING"
    | "REVIEW_REQUIRED"
    | "APPROVED"
    | "SCHEDULED"
    | "PUBLISHING"
    | "PUBLISHED"
    | "COLLECTING_METRICS"
    | "FAILED";

export const STATUS_META: Record<string, { label: string; tone: "gray" | "purple" | "orange" | "green" | "red" }> = {
    DRAFT: { label: "草稿", tone: "gray" },
    GENERATING_COPY: { label: "文案生成中", tone: "purple" },
    COPY_READY: { label: "待审核", tone: "orange" },
    GENERATING_ASSETS: { label: "素材生成中", tone: "purple" },
    RENDERING: { label: "视频渲染中", tone: "purple" },
    REVIEW_REQUIRED: { label: "待人工复核", tone: "orange" },
    APPROVED: { label: "已通过", tone: "green" },
    SCHEDULED: { label: "已排期", tone: "green" },
    PUBLISHING: { label: "发布中", tone: "purple" },
    PUBLISHED: { label: "已发布", tone: "green" },
    COLLECTING_METRICS: { label: "数据回收中", tone: "purple" },
    FAILED: { label: "失败", tone: "red" },
};

export function statusLabel(status: string) {
    return STATUS_META[status]?.label || status;
}

export function statusTone(status: string) {
    return STATUS_META[status]?.tone || "gray";
}

export const PLATFORM_NAMES: Record<string, string> = { xiaohongshu: "小红书", shipinhao: "微信视频号", douyin: "抖音", bilibili: "B站", kuaishou: "快手" };

export function platformName(id: string) {
    return PLATFORM_NAMES[id] || id;
}

export function formatDateTime(value?: string | Date | null) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** LLM 生成的版本产物（worker 写入 contentVersion.output） */
export type ContentVersionOutput = { title?: string; body?: string; hashtags?: string[]; hook?: string } | null;

export type ContentItem = {
    id: string;
    topic: string;
    title?: string | null;
    body?: string | null;
    status: string;
    platforms: string[];
    createdAt: string;
    updatedAt: string;
    versions?: Array<{ version: number; title?: string | null; body?: string | null; output?: ContentVersionOutput }>;
    jobs?: Array<{ id: string; type: string; status: string; errorMessage?: string | null }>;
    schedules?: Array<{ id: string; platform: string; scheduledAt: string; status: string }>;
};

export type ApiEnvelope<T> = { data?: T; error?: { message?: string } };
