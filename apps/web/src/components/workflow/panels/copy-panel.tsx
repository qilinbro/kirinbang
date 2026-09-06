"use client";

import { useEffect, useState } from "react";

import { api, jsonBody } from "@/lib/client";

import type { PanelProps } from "../workflow-nodes";

/** 文案生成参数（generate-copy 接口，v1 新增） */
export const COPY_STYLES = [
    { value: "professional", label: "专业" },
    { value: "casual", label: "轻松" },
    { value: "sharp", label: "犀利" },
    { value: "friendly", label: "亲和" },
] as const;

export const COPY_HOOKS = [
    { value: "question", label: "问题型" },
    { value: "story", label: "故事型" },
    { value: "conflict", label: "冲突型" },
    { value: "data", label: "数据型" },
] as const;

export const COPY_LENGTHS = [
    { value: "15s", label: "15 秒" },
    { value: "30s", label: "30 秒" },
    { value: "60s", label: "60 秒" },
] as const;

type CopyParams = { style?: string; hookType?: string; lengthHint?: string };

const REGENERATABLE = ["DRAFT", "FAILED", "COPY_READY"];

/** 文案节点：输入（选题+人设）只读；参数（风格/开头/篇幅）可调；重新生成走 LLM */
export function CopyPanel({ task, busy, act }: PanelProps) {
    const saved = ((task.metadata as Record<string, unknown> | null)?.copyParams as CopyParams | undefined) || {};
    const [style, setStyle] = useState(saved.style || "professional");
    const [hookType, setHookType] = useState(saved.hookType || "question");
    const [lengthHint, setLengthHint] = useState(saved.lengthHint || "30s");
    const [titleDraft, setTitleDraft] = useState(task.title || "");
    const [bodyDraft, setBodyDraft] = useState(task.body || "");
    const [hashtagDraft, setHashtagDraft] = useState((task.hashtags || []).join(", "));

    useEffect(() => {
        setTitleDraft(task.title || "");
        setBodyDraft(task.body || "");
        setHashtagDraft((task.hashtags || []).join(", "));
    }, [task]);

    const canRegenerate = REGENERATABLE.includes(task.status);

    const regenerate = () =>
        act("已按当前参数重新生成文案", () =>
            api(`/api/content-tasks/${task.id}/generate-copy`, { method: "POST", body: jsonBody({ style, hookType, lengthHint }) }));

    const save = () =>
        act("文案已保存", () =>
            api(`/api/content-tasks/${task.id}`, {
                method: "PATCH",
                body: jsonBody({
                    title: titleDraft || undefined,
                    body: bodyDraft,
                    hashtags: hashtagDraft ? hashtagDraft.split(/[,，]/).map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean) : [],
                }),
            }));

    return (
        <div>
            <label className="field-label">输入 · 选题</label>
            <p className="wf-text">{task.topicText}</p>
            <label className="field-label">输入 · 数字人人设{task.persona ? `（${task.persona.name}）` : ""}</label>
            <p className="wf-text">{task.persona ? `${task.persona.positioning || "未填写定位"} · ${task.persona.style || "自然口播"}` : "未指定（自然口播）"}</p>

            <div className="wf-params">
                <label className="field-label">语言风格</label>
                <div className="wf-chip-row">{COPY_STYLES.map((item) => <button key={item.value} className={"chip" + (style === item.value ? " on" : "")} disabled={busy} onClick={() => setStyle(item.value)}>{item.label}</button>)}</div>
                <label className="field-label">开头模式</label>
                <div className="wf-chip-row">{COPY_HOOKS.map((item) => <button key={item.value} className={"chip" + (hookType === item.value ? " on" : "")} disabled={busy} onClick={() => setHookType(item.value)}>{item.label}</button>)}</div>
                <label className="field-label">口播篇幅</label>
                <div className="wf-chip-row">{COPY_LENGTHS.map((item) => <button key={item.value} className={"chip" + (lengthHint === item.value ? " on" : "")} disabled={busy} onClick={() => setLengthHint(item.value)}>{item.label}</button>)}</div>
            </div>

            <label className="field-label">标题（可人工修订）</label>
            <input className="topic-input" value={titleDraft} onChange={(event) => setTitleDraft(event.target.value)} placeholder="（未生成）" />
            <label className="field-label" style={{ marginTop: 10 }}>正文（可人工修订）</label>
            <textarea className="topic-input" rows={6} value={bodyDraft} onChange={(event) => setBodyDraft(event.target.value)} placeholder="（未生成）" />
            <label className="field-label" style={{ marginTop: 10 }}>话题标签（逗号分隔）</label>
            <input className="topic-input" value={hashtagDraft} onChange={(event) => setHashtagDraft(event.target.value)} />

            <div className="wf-actions">
                <button className="primary-button" disabled={busy || !canRegenerate} onClick={regenerate}>{canRegenerate ? "重新生成" : "当前状态不可生成"}</button>
                <button className="button" disabled={busy} onClick={save}>保存修订</button>
            </div>
        </div>
    );
}
