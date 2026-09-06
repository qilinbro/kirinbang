"use client";

import { useEffect, useState } from "react";

import { api, jsonBody } from "@/lib/client";

import type { PanelProps } from "../workflow-nodes";

const SIZE_OPTIONS = [
    { value: "720x1280", label: "竖版 720×1280" },
    { value: "1080x1920", label: "竖版 1080×1920" },
    { value: "1280x720", label: "横版 1280×720" },
    { value: "1920x1080", label: "横版 1920×1080" },
];

const GENERATABLE = ["COPY_READY", "VIDEO_READY", "IN_REVIEW", "DRAFT", "FAILED"];

/** 数字人视频节点：选人物 + 提示词/时长/画幅 → video-gateway（Seedance） */
export function VideoPanel({ task, busy, act }: PanelProps) {
    const [personas, setPersonas] = useState<Array<{ id: string; name: string }>>([]);
    const [personaId, setPersonaId] = useState(task.persona?.id || "");
    const [prompt, setPrompt] = useState("");
    const [seconds, setSeconds] = useState(5);
    const [size, setSize] = useState("720x1280");

    useEffect(() => {
        api<{ items: Array<{ id: string; name: string }> }>("/api/personas?status=ACTIVE&pageSize=100")
            .then((payload) => setPersonas(payload.items || []))
            .catch(() => setPersonas([]));
    }, []);

    const canGenerate = GENERATABLE.includes(task.status);
    const generating = task.status === "VIDEO_GENERATING";

    const changePersona = (value: string) => {
        setPersonaId(value);
        if (value !== (task.persona?.id || "")) {
            void act("数字人已切换", () => api(`/api/content-tasks/${task.id}`, { method: "PATCH", body: jsonBody({ personaId: value || null }) }));
        }
    };

    const generate = () =>
        act("已提交视频生成", () =>
            api(`/api/content-tasks/${task.id}/generate-video`, { method: "POST", body: jsonBody({ prompt: prompt.trim() || undefined, seconds, size }) }));

    return (
        <div>
            <label className="field-label">数字人形象（参考图驱动）</label>
            <select className="account-select" value={personaId} onChange={(event) => changePersona(event.target.value)}>
                <option value="">不使用数字人</option>
                {personas.map((persona) => <option key={persona.id} value={persona.id}>{persona.name}</option>)}
            </select>
            <label className="field-label" style={{ marginTop: 10 }}>视频提示词（可选，默认用文案正文）</label>
            <textarea className="topic-input" rows={3} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="例：专业顾问站在明亮客厅，对镜头自然讲解" />
            <div className="create-row" style={{ marginTop: 10 }}>
                <select className="account-select" value={seconds} onChange={(event) => setSeconds(Number(event.target.value))}>
                    {[3, 5, 8, 10, 15].map((value) => <option key={value} value={value}>{value} 秒</option>)}
                </select>
                <select className="account-select" value={size} onChange={(event) => setSize(event.target.value)}>
                    {SIZE_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
            </div>
            <p className="canvas-note">由 video-gateway 调用即梦 Seedance，生成约 1-3 分钟；生成中页面自动刷新。</p>
            <div className="wf-actions">
                <button className="primary-button" disabled={busy || !canGenerate || generating} onClick={generate}>
                    {generating ? "生成中…" : canGenerate ? "生成视频" : "当前状态不可生成"}
                </button>
            </div>
        </div>
    );
}
