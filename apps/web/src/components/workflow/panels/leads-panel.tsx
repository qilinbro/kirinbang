"use client";

import Link from "next/link";
import { useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { leadStatusLabel, leadStatusTone } from "@/lib/content-status";

import type { PanelProps } from "../workflow-nodes";

/** 线索客户节点：本条内容带来的线索（列表 + 快速录入，自动关联来源内容） */
export function LeadsPanel({ task, busy, act }: PanelProps) {
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");

    const create = () => {
        if (!name.trim()) return;
        act("线索已录入并关联本内容", () =>
            api("/api/leads", { method: "POST", body: jsonBody({ name: name.trim(), phone: phone.trim() || undefined, sourcePlatform: task.platforms[0], sourceContentId: task.id, note: `来自内容任务：${task.title || task.topicText.slice(0, 40)}` }) }));
        setName("");
        setPhone("");
    };

    return (
        <div>
            {task.leads.length === 0 ? (
                <div className="empty-state">本内容暂无线索；有私信咨询时可在此录入</div>
            ) : (
                <div className="mini-list">
                    {task.leads.map((lead) => (
                        <Link key={lead.id} className="mini-row" href={`/leads/${lead.id}`}>
                            <span className={"tone-dot " + leadStatusTone(lead.status)} />
                            <div className="mini-main"><strong>{lead.name}</strong><small>{leadStatusLabel(lead.status)}</small></div>
                        </Link>
                    ))}
                </div>
            )}
            <label className="field-label" style={{ marginTop: 12 }}>快速录入线索</label>
            <div className="create-row">
                <input className="topic-input" placeholder="客户称呼" value={name} onChange={(event) => setName(event.target.value)} />
                <input className="topic-input" placeholder="电话（可选）" value={phone} onChange={(event) => setPhone(event.target.value)} />
                <button className="button" disabled={busy || !name.trim()} onClick={create}>录入</button>
            </div>
            <p className="canvas-note">录入后自动关联本条内容为来源，可在「客户中心」继续跟进聊天与状态。</p>
        </div>
    );
}
