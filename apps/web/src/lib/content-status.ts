/** 内容状态 → UI 展示（客户端组件共用）· v3 八态状态机 */

export type ContentStatus =
    | "DRAFT"
    | "COPY_GENERATING"
    | "COPY_READY"
    | "VIDEO_GENERATING"
    | "VIDEO_READY"
    | "IN_REVIEW"
    | "APPROVED"
    | "PUBLISHED"
    | "FAILED";

export const STATUS_META: Record<string, { label: string; tone: "gray" | "purple" | "orange" | "green" | "red" }> = {
    DRAFT: { label: "草稿", tone: "gray" },
    COPY_GENERATING: { label: "文案生成中", tone: "purple" },
    COPY_READY: { label: "文案就绪", tone: "orange" },
    VIDEO_GENERATING: { label: "视频生成中", tone: "purple" },
    VIDEO_READY: { label: "视频就绪", tone: "orange" },
    IN_REVIEW: { label: "待审核", tone: "orange" },
    APPROVED: { label: "已通过", tone: "green" },
    PUBLISHED: { label: "已发布", tone: "green" },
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

export const LEAD_STATUS_META: Record<string, { label: string; tone: "gray" | "blue" | "orange" | "green" | "red" }> = {
    NEW: { label: "新线索", tone: "blue" },
    CONTACTED: { label: "已联系", tone: "gray" },
    INTERESTED: { label: "意向客户", tone: "orange" },
    WON: { label: "成交", tone: "green" },
    LOST: { label: "失败", tone: "red" },
};

export function leadStatusLabel(status: string) {
    return LEAD_STATUS_META[status]?.label || status;
}

export function leadStatusTone(status: string) {
    return LEAD_STATUS_META[status]?.tone || "gray";
}

export function formatDateTime(value?: string | Date | null) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** LLM 生成的版本产物（写入 ContentTask.versions[] 的 output） */
export type ContentVersionOutput = { title?: string; body?: string; hashtags?: string[]; hook?: string; spoken_script?: string } | null;

export type ContentTaskItem = {
    id: string;
    topicText: string;
    title?: string | null;
    body?: string | null;
    status: string;
    platforms: string[];
    hashtags?: string[];
    createdAt: string;
    updatedAt: string;
    persona?: { id: string; name: string; avatarUrl?: string | null } | null;
    topic?: { id: string; title: string } | null;
    versions?: Array<{ version: number; title?: string | null; body?: string | null; output?: ContentVersionOutput; createdAt?: string }>;
    jobs?: Array<{ id: string; type: string; status: string; errorMessage?: string | null; createdAt?: string }>;
    videos?: VideoAssetItem[];
    publishTasks?: PublishTaskItem[];
};

export type VideoAssetItem = {
    id: string;
    status: string;
    url?: string | null;
    prompt?: string | null;
    durationSec?: number | null;
    size?: string | null;
    externalTaskId?: string | null;
    error?: string | null;
    createdAt: string;
};

export type PublishTaskItem = {
    id: string;
    platform: string;
    publisherAccountId: string;
    scheduledAt: string;
    status: string;
    externalPublishId?: string | null;
    error?: string | null;
};

export type PersonaItem = {
    id: string;
    name: string;
    avatarUrl?: string | null;
    voice?: string | null;
    style?: string | null;
    industry?: string | null;
    positioning?: string | null;
    notes?: string | null;
    status: string;
    createdAt: string;
    _count?: { tasks: number };
};

export type LeadItem = {
    id: string;
    name: string;
    phone?: string | null;
    sourcePlatform?: string | null;
    status: string;
    note?: string | null;
    lastContactedAt?: string | null;
    createdAt: string;
    updatedAt: string;
    sourceContent?: { id: string; title?: string | null } | null;
    assignee?: { id: string; email: string } | null;
    conversations?: ConversationItem[];
};

export type ConversationItem = {
    id: string;
    channel: string;
  messages: Array<{ id: string; direction: string; content: string; occurredAt: string }>;
};

export type ApiEnvelope<T> = { data?: T; error?: { message?: string } };
