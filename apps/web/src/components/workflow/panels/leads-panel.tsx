"use client";

import { useCallback, useEffect, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { LEAD_STATUS_META, leadStatusLabel, leadStatusTone } from "@/lib/content-status";

import type { PanelProps } from "../workflow-nodes";

type LeadDetail = {
    id: string;
    name: string;
    status: string;
    phone?: string | null;
    note?: string | null;
    conversations: Array<{ id: string; messages: Array<{ id: string; direction: string; content: string; occurredAt: string }> }>;
};

/** 线索客户节点：列表 + 抽屉内完整跟进（聊天录入/状态流转），全程不跳转 */
export function LeadsPanel({ task, busy, act }: PanelProps) {
    const [selectedId, setSelectedId] = useState("");
    const [detail, setDetail] = useState<LeadDetail | null>(null);
    const [draft, setDraft] = useState("");
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");

    const loadDetail = useCallback(async (id: string) => {
        try {
            setDetail(await api<LeadDetail>(`/api/leads/${id}`));
        } catch {
            setDetail(null);
        }
    }, []);

    useEffect(() => {
        if (selectedId) void loadDetail(selectedId);
        else setDetail(null);
    }, [selectedId, loadDetail, task.updatedAt]);

    const messages = detail?.conversations.flatMap((conversation) => conversation.messages) || [];

    const create = () => {
        if (!name.trim()) return;
        void act("线索已录入并关联本内容", async () => {
            await api("/api/leads", { method: "POST", body: jsonBody({ name: name.trim(), phone: phone.trim() || undefined, sourcePlatform: task.platforms[0], sourceContentId: task.id, note: `来自内容任务：${task.title || task.topicText.slice(0, 40)}` }) });
            setName("");
            setPhone("");
        });
    };

    const sendMessage = (direction: "inbound" | "outbound") => {
        if (!selectedId || !draft.trim()) return;
        void act(direction === "inbound" ? "已记录客户消息" : "已记录回复", async () => {
            await api(`/api/leads/${selectedId}/messages`, { method: "POST", body: jsonBody({ direction, content: draft.trim() }) });
            setDraft("");
            await loadDetail(selectedId);
        });
    };

    const changeStatus = (status: string) => {
        if (!selectedId || status === detail?.status) return;
        void act(`线索已转为「${leadStatusLabel(status)}」`, async () => {
            await api(`/api/leads/${selectedId}`, { method: "PATCH", body: jsonBody({ status }) });
            await loadDetail(selectedId);
        });
    };

    return (
        <div>
            <div className="mini-list">
                {task.leads.length === 0 ? (
                    <div className="empty-state">本内容暂无线索；有私信咨询时可在此录入</div>
                ) : task.leads.map((lead) => (
                    <button key={lead.id} className={"mini-row wf-lead-row" + (selectedId === lead.id ? " on" : "")} onClick={() => setSelectedId(selectedId === lead.id ? "" : lead.id)}>
                        <span className={"tone-dot " + leadStatusTone(lead.status)} />
                        <div className="mini-main"><strong>{lead.name}</strong><small>{leadStatusLabel(lead.status)}</small></div>
                        <small className="wf-lead-toggle">{selectedId === lead.id ? "收起" : "跟进"}</small>
                    </button>
                ))}
            </div>

            {detail ? (
                <div className="wf-lead-detail">
                    <div className="wf-chip-row" style={{ margin: "8px 0" }}>
                        {Object.entries(LEAD_STATUS_META).map(([value, meta]) => (
                            <button key={value} className={"chip" + (detail.status === value ? " on" : "")} disabled={busy} onClick={() => changeStatus(value)}>{meta.label}</button>
                        ))}
                    </div>
                    {detail.phone ? <p className="canvas-note">电话：{detail.phone}{detail.note ? ` · ${detail.note}` : ""}</p> : null}
                    <div className="wf-chat">
                        {messages.length === 0 ? <p className="canvas-note">暂无聊天记录，用下方输入框人工记录「客户说/我回复」</p> : messages.map((message) => (
                            <div key={message.id} className={"wf-bubble " + (message.direction === "outbound" ? "out" : "in")}>{message.content}</div>
                        ))}
                    </div>
                    <div className="create-row" style={{ marginTop: 8 }}>
                        <input className="topic-input" style={{ flex: 1 }} placeholder="输入聊天内容…" value={draft} onChange={(event) => setDraft(event.target.value)} />
                        <button className="table-button" disabled={busy || !draft.trim()} onClick={() => sendMessage("inbound")}>客户说</button>
                        <button className="table-button" disabled={busy || !draft.trim()} onClick={() => sendMessage("outbound")}>我回复</button>
                    </div>
                </div>
            ) : null}

            <label className="field-label" style={{ marginTop: 14 }}>快速录入线索</label>
            <div className="create-row">
                <input className="topic-input" placeholder="客户称呼" value={name} onChange={(event) => setName(event.target.value)} />
                <input className="topic-input" placeholder="电话（可选）" value={phone} onChange={(event) => setPhone(event.target.value)} />
                <button className="button" disabled={busy || !name.trim()} onClick={create}>录入</button>
            </div>
            <p className="canvas-note">录入后自动关联本条内容为来源，跟进与转化在上方完成。</p>
        </div>
    );
}
