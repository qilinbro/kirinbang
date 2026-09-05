"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { formatDateTime, leadStatusLabel, leadStatusTone, platformName, type LeadItem } from "@/lib/content-status";

const NEXT_STATUSES = ["NEW", "CONTACTED", "INTERESTED", "WON", "LOST"];

export default function LeadDetailPage() {
    const params = useParams<{ id: string }>();
    const id = params.id;
    const [lead, setLead] = useState<LeadItem | null>(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [direction, setDirection] = useState<"inbound" | "outbound">("inbound");
    const [noteDraft, setNoteDraft] = useState("");
    const bottomRef = useRef<HTMLDivElement>(null);

    const load = useCallback(async () => {
        if (!id) return;
        try {
            const data = await api<LeadItem>(`/api/leads/${id}`);
            setLead(data);
            setNoteDraft(data.note || "");
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "加载失败");
        }
    }, [id]);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [lead]);

    async function act(label: string, fn: () => Promise<unknown>) {
        if (busy) return;
        setBusy(true);
        try {
            await fn();
            setNotice(label);
            setError("");
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "操作失败");
        } finally {
            setBusy(false);
        }
    }

    const changeStatus = (status: string) => act(`状态已更新为「${leadStatusLabel(status)}」`, () =>
        api(`/api/leads/${id}`, { method: "PATCH", body: jsonBody({ status }) }));

    const saveNote = () => act("备注已保存", () => api(`/api/leads/${id}`, { method: "PATCH", body: jsonBody({ note: noteDraft }) }));

    const sendMessage = () => {
        if (!message.trim()) return;
        const content = message;
        setMessage("");
        act(direction === "outbound" ? "已记录我方回复" : "已记录客户消息", () =>
            api(`/api/leads/${id}/messages`, { method: "POST", body: jsonBody({ direction, content }) }));
    };

    if (!lead && !error) return <div className="page-content"><div className="empty-state">加载中…</div></div>;
    if (!lead) return <div className="page-content">{error ? <div className="error-box page-error">{error}</div> : null}<Link className="button" href="/leads">← 返回客户中心</Link></div>;

    const messages = lead.conversations?.flatMap((conversation) => conversation.messages) || [];

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">CRM · LEAD</p>
                    <h1>{lead.name}</h1>
                    <p>
                        <em className={"status-chip " + leadStatusTone(lead.status)}>{leadStatusLabel(lead.status)}</em>
                        {"  "}{lead.phone || "无联系方式"}
                        {lead.sourcePlatform ? ` · 来自 ${platformName(lead.sourcePlatform)}` : ""}
                        {lead.sourceContent ? <> · <Link href={`/creation/${lead.sourceContent.id}`}>关联内容</Link></> : ""}
                        {lead.assignee ? ` · 负责人 ${lead.assignee.email}` : ""}
                        {" · "}最近联系 {lead.lastContactedAt ? formatDateTime(lead.lastContactedAt) : "—"}
                    </p>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    {NEXT_STATUSES.filter((status) => status !== lead.status).map((status) => (
                        <button key={status} className="table-button" disabled={busy} onClick={() => changeStatus(status)}>{leadStatusLabel(status)}</button>
                    ))}
                    <Link className="button" href="/leads">← 列表</Link>
                </div>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}

            <div className="two-col">
                <div className="panel" style={{ display: "flex", flexDirection: "column", minHeight: 420 }}>
                    <div className="panel-title"><div><h2>沟通记录</h2><p>人工录入聊天内容（复制私信对话），私信抓取上线后自动同步</p></div></div>
                    <div className="comments-list" style={{ flex: 1, overflow: "auto" }}>
                        {messages.length === 0 ? (
                            <div className="empty-state"><strong>暂无沟通记录</strong><span>在下方录入第一条对话</span></div>
                        ) : [...messages].sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()).map((item) => (
                            <div key={item.id} className="comment-row" style={{ alignItems: item.direction === "outbound" ? "flex-end" : "flex-start" }}>
                                <span>{item.direction === "outbound" ? "我" : lead.name} · {formatDateTime(item.occurredAt)}</span>
                                <div style={{
                                    padding: "8px 12px",
                                    borderRadius: 8,
                                    background: item.direction === "outbound" ? "#eaf4ee" : "#f1f4f2",
                                    fontSize: 12,
                                    lineHeight: 1.7,
                                    whiteSpace: "pre-wrap",
                                    maxWidth: "80%",
                                }}>{item.content}</div>
                            </div>
                        ))}
                        <div ref={bottomRef} />
                    </div>
                    <div className="reply-box">
                        <select className="account-select" style={{ width: 110 }} value={direction} onChange={(event) => setDirection(event.target.value as "inbound" | "outbound")}>
                            <option value="inbound">客户说</option>
                            <option value="outbound">我回复</option>
                        </select>
                        <input className="filter-input" placeholder={direction === "inbound" ? "客户发来的内容…" : "我方回复的内容…"} value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") sendMessage(); }} />
                        <button className="button" disabled={busy || !message.trim()} onClick={sendMessage}>记录</button>
                    </div>
                </div>

                <div className="panel" style={{ alignSelf: "start" }}>
                    <div className="panel-title"><div><h2>跟进备注</h2><p>客户需求、预算、看房进展等</p></div></div>
                    <textarea className="topic-input" rows={8} value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} />
                    <div className="create-row">
                        <span style={{ flex: 1 }} />
                        <button className="button" disabled={busy} onClick={saveNote}>保存备注</button>
                    </div>
                    <p className="canvas-note" style={{ marginTop: 14 }}>线索创建于 {formatDateTime(lead.createdAt)} · 更新于 {formatDateTime(lead.updatedAt)}</p>
                </div>
            </div>
        </div>
    );
}
