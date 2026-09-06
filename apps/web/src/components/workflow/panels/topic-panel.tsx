"use client";

import { useEffect, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import type { PanelProps } from "../workflow-nodes";

/** 选题节点：查看绑定选题；可切换选题库条目或直接改选题文本 */
export function TopicPanel({ task, busy, act }: PanelProps) {
    const [topics, setTopics] = useState<Array<{ id: string; title: string }>>([]);
    const [topicId, setTopicId] = useState(task.topic?.id || "");
    const [text, setText] = useState(task.topicText);

    useEffect(() => {
        api<{ items: Array<{ id: string; title: string }> }>("/api/topics?status=OPEN&pageSize=100")
            .then((payload) => setTopics(payload.items || []))
            .catch(() => setTopics([]));
    }, []);

    const save = () =>
        act("选题已更新", () =>
            api(`/api/content-tasks/${task.id}`, { method: "PATCH", body: jsonBody({ topicId: topicId || null, topicText: text.trim() }) }));

    return (
        <div>
            <label className="field-label">当前选题文本（供文案/视频生成使用）</label>
            <textarea className="topic-input" rows={3} value={text} onChange={(event) => setText(event.target.value)} />
            <label className="field-label" style={{ marginTop: 10 }}>引用选题库（可选）</label>
            <select className="account-select" value={topicId} onChange={(event) => setTopicId(event.target.value)}>
                <option value="">不引用（自由选题）</option>
                {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
            </select>
            <p className="canvas-note">切换引用不会自动改写选题文本，请同步修改上方文本。</p>
            <div style={{ marginTop: 12, display: "flex", justifyContent: "flex-end" }}>
                <button className="primary-button" disabled={busy || !text.trim()} onClick={save}>保存</button>
            </div>
        </div>
    );
}
