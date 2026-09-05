"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { formatDateTime, leadStatusLabel, leadStatusTone, platformName, type LeadItem } from "@/lib/content-status";

const STATUSES = ["NEW", "CONTACTED", "INTERESTED", "WON", "LOST"];

export default function LeadsPage() {
    const [items, setItems] = useState<LeadItem[]>([]);
    const [byStatus, setByStatus] = useState<Array<{ status: string; _count: number }>>([]);
    const [status, setStatus] = useState("");
    const [q, setQ] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState({ name: "", phone: "", sourcePlatform: "xiaohongshu", note: "" });
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const params = new URLSearchParams({ page: "1", pageSize: "100" });
            if (status) params.set("status", status);
            if (q.trim()) params.set("q", q.trim());
            const data = await api<{ items: LeadItem[]; byStatus: Array<{ status: string; _count: number }> }>(`/api/leads?${params}`);
            setItems(data.items);
            setByStatus(data.byStatus);
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "加载失败");
        }
    }, [status, q]);

    useEffect(() => {
        const timer = window.setTimeout(load, q ? 300 : 0);
        return () => window.clearTimeout(timer);
    }, [load, q]);

    async function submit() {
        if (busy || form.name.trim().length < 1) return;
        setBusy(true);
        try {
            await api("/api/leads", {
                method: "POST",
                body: jsonBody({ name: form.name.trim(), phone: form.phone.trim() || undefined, sourcePlatform: form.sourcePlatform || undefined, note: form.note.trim() || undefined }),
            });
            setForm({ name: "", phone: "", sourcePlatform: "xiaohongshu", note: "" });
            setShowForm(false);
            setNotice("线索已录入，点击进入详情可记录沟通");
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "录入失败");
        } finally {
            setBusy(false);
        }
    }

    const statusCount = (value: string) => byStatus.find((row) => row.status === value)?._count || 0;

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">CRM · LEADS</p>
                    <h1>客户中心</h1>
                    <p>私信/评论来的客户统一录入跟进，替代 Excel · 第一阶段人工录入，私信抓取后自动归集</p>
                </div>
                <button className="button" onClick={() => setShowForm((current) => !current)}>＋ 录入线索</button>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}

            {showForm ? (
                <div className="panel create-panel">
                    <div className="panel-title"><div><h2>新线索</h2><p>来源内容可在详情页关联到具体作品</p></div></div>
                    <div className="create-row" style={{ marginTop: 0 }}>
                        <input className="topic-input" style={{ flex: 1 }} placeholder="客户称呼，例如：王女士" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                        <input className="topic-input" style={{ flex: 1 }} placeholder="电话/微信号" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
                        <select className="account-select" value={form.sourcePlatform} onChange={(event) => setForm({ ...form, sourcePlatform: event.target.value })}>
                            <option value="xiaohongshu">来自小红书</option>
                            <option value="shipinhao">来自视频号</option>
                            <option value="manual">其他/线下</option>
                        </select>
                    </div>
                    <textarea className="topic-input" rows={2} style={{ marginTop: 8 }} placeholder="备注：需求、预算、关注小区…" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
                    <div className="create-row">
                        <span style={{ flex: 1 }} />
                        <button className="button" disabled={busy || !form.name.trim()} onClick={submit}>保存线索</button>
                    </div>
                </div>
            ) : null}

            <div className="stat-grid">
                {STATUSES.map((value) => (
                    <button key={value} type="button" className="stat-card" style={{ textAlign: "left", cursor: "pointer", border: status === value ? "1px solid #548468" : undefined }} onClick={() => setStatus(status === value ? "" : value)}>
                        <small>{leadStatusLabel(value)}</small>
                        <strong>{statusCount(value)}</strong>
                        <span>{status === value ? "点击取消筛选" : "点击筛选"}</span>
                    </button>
                ))}
            </div>

            <div className="filter-row">
                <input className="filter-input" placeholder="搜索姓名 / 电话…" value={q} onChange={(event) => setQ(event.target.value)} />
                <span className="count-badge">{items.length} 条线索</span>
            </div>

            <div className="topic-list">
                {items.length === 0 && !error ? (
                    <div className="panel"><div className="empty-state"><strong>暂无线索</strong><span>发布内容带来私信咨询后，点右上角「录入线索」开始跟进</span></div></div>
                ) : items.map((lead) => (
                    <Link key={lead.id} className="panel topic-item" href={`/leads/${lead.id}`} style={{ display: "block" }}>
                        <div className="topic-item-head">
                            <em className={"status-chip " + leadStatusTone(lead.status)}>{leadStatusLabel(lead.status)}</em>
                            <div className="mini-main">
                                <strong>{lead.name}{lead.phone ? ` · ${lead.phone}` : ""}</strong>
                                <small>
                                    {lead.sourcePlatform ? `来自 ${platformName(lead.sourcePlatform)}` : "来源未记录"}
                                    {lead.sourceContent ? ` · ${lead.sourceContent.title || "关联内容"}` : ""}
                                    {" · "}最近联系 {lead.lastContactedAt ? formatDateTime(lead.lastContactedAt) : "—"}
                                    {" · "}录入 {formatDateTime(lead.createdAt)}
                                </small>
                            </div>
                            <span style={{ color: "#48745a", fontSize: 12, fontWeight: 700 }}>跟进 →</span>
                        </div>
                        {lead.note ? <p className="topic-excerpt">{lead.note}</p> : null}
                    </Link>
                ))}
            </div>
        </div>
    );
}
