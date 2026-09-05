"use client";

import { useCallback, useEffect, useState } from "react";

import { api, jsonBody } from "@/lib/client";
import { formatDateTime, type PersonaItem } from "@/lib/content-status";

const EMPTY_FORM = { name: "", avatarUrl: "", voice: "", style: "", industry: "", positioning: "", notes: "" };

export default function PersonasPage() {
    const [items, setItems] = useState<PersonaItem[]>([]);
    const [showArchived, setShowArchived] = useState(false);
    const [form, setForm] = useState({ ...EMPTY_FORM });
    const [editingId, setEditingId] = useState("");
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const data = await api<{ items: PersonaItem[] }>("/api/personas?pageSize=100" + (showArchived ? "" : "&status=ACTIVE"));
            setItems(data.items);
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "加载失败");
        }
    }, [showArchived]);

    useEffect(() => {
        void load();
    }, [load]);

    function set<K extends keyof typeof form>(key: K, value: string) {
        setForm((current) => ({ ...current, [key]: value }));
    }

    async function submit() {
        if (busy || form.name.trim().length < 1) return;
        setBusy(true);
        try {
            const payload = {
                name: form.name.trim(),
                avatarUrl: form.avatarUrl.trim() || undefined,
                voice: form.voice.trim() || undefined,
                style: form.style.trim() || undefined,
                industry: form.industry.trim() || undefined,
                positioning: form.positioning.trim() || undefined,
                notes: form.notes.trim() || undefined,
            };
            if (editingId) {
                await api(`/api/personas/${editingId}`, { method: "PATCH", body: jsonBody(payload) });
                setNotice(`数字人「${payload.name}」已更新`);
            } else {
                await api("/api/personas", { method: "POST", body: jsonBody(payload) });
                setNotice(`数字人「${payload.name}」已创建，可在内容任务中引用`);
            }
            setForm({ ...EMPTY_FORM });
            setEditingId("");
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "保存失败");
        } finally {
            setBusy(false);
        }
    }

    function edit(persona: PersonaItem) {
        setEditingId(persona.id);
        setForm({ name: persona.name, avatarUrl: persona.avatarUrl || "", voice: persona.voice || "", style: persona.style || "", industry: persona.industry || "", positioning: persona.positioning || "", notes: persona.notes || "" });
    }

    async function archive(persona: PersonaItem) {
        try {
            await api(`/api/personas/${persona.id}`, { method: "PATCH", body: jsonBody({ status: "ARCHIVED" }) });
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "操作失败");
        }
    }

    async function restore(persona: PersonaItem) {
        try {
            await api(`/api/personas/${persona.id}`, { method: "PATCH", body: jsonBody({ status: "ACTIVE" }) });
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "操作失败");
        }
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">DIGITAL HUMAN</p>
                    <h1>数字人工厂</h1>
                    <p>维护数字人人物库：参考图 + 人设 + 声音，生成视频时自动套用（当前经即梦 Seedance 图生视频，OmniHuman 口播链路规划中）</p>
                </div>
                <span className="count-badge">{items.length} 个人物</span>
            </div>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}

            <div className="panel create-panel">
                <div className="panel-title"><div><h2>{editingId ? "编辑数字人" : "新建数字人"}</h2><p>参考图建议：正面半身、光线均匀、无遮挡</p></div></div>
                <div className="create-row" style={{ marginTop: 0 }}>
                    <input className="topic-input" style={{ flex: 1 }} placeholder="姓名，例如：张老师" value={form.name} onChange={(event) => set("name", event.target.value)} />
                    <input className="topic-input" style={{ flex: 1.4 }} placeholder="参考图 URL（avatarUrl）" value={form.avatarUrl} onChange={(event) => set("avatarUrl", event.target.value)} />
                    <input className="topic-input" style={{ flex: 1 }} placeholder="音色，例如：沉稳男声" value={form.voice} onChange={(event) => set("voice", event.target.value)} />
                </div>
                <div className="create-row">
                    <input className="topic-input" style={{ flex: 1 }} placeholder="行业，例如：房产置业顾问" value={form.industry} onChange={(event) => set("industry", event.target.value)} />
                    <input className="topic-input" style={{ flex: 1 }} placeholder="人设风格，例如：专业、亲和、不说场面话" value={form.style} onChange={(event) => set("style", event.target.value)} />
                </div>
                <input className="topic-input" style={{ marginTop: 8 }} placeholder="定位一句话，例如：帮首次置业家庭避坑的买房顾问" value={form.positioning} onChange={(event) => set("positioning", event.target.value)} />
                <textarea className="topic-input" rows={2} style={{ marginTop: 8 }} placeholder="备注（口播习惯、常用话术、注意事项）" value={form.notes} onChange={(event) => set("notes", event.target.value)} />
                <div className="create-row">
                    {form.avatarUrl ? <img src={form.avatarUrl} alt="参考图预览" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 6 }} /> : null}
                    <span style={{ flex: 1 }} />
                    {editingId ? <button className="danger-button" onClick={() => { setEditingId(""); setForm({ ...EMPTY_FORM }); }}>取消编辑</button> : null}
                    <button className="button" disabled={busy || !form.name.trim()} onClick={submit}>{editingId ? "保存修改" : "＋ 创建数字人"}</button>
                </div>
            </div>

            <div className="filter-row">
                <button type="button" className={"chip" + (showArchived ? " on" : "")} onClick={() => setShowArchived((current) => !current)}>{showArchived ? "✓ 含已归档" : "只看启用中"}</button>
            </div>

            <div className="topic-list">
                {items.length === 0 && !error ? (
                    <div className="panel"><div className="empty-state"><strong>人物库为空</strong><span>创建第一个数字人，生成视频时即可引用其参考图与人设</span></div></div>
                ) : items.map((persona) => (
                    <div key={persona.id} className="panel topic-item">
                        <div className="topic-item-head">
                            {persona.avatarUrl ? (
                                <img src={persona.avatarUrl} alt={persona.name} style={{ width: 44, height: 44, borderRadius: 8, objectFit: "cover" }} />
                            ) : (
                                <div style={{ width: 44, height: 44, borderRadius: 8, background: "#eaf5ed", color: "#377651", display: "grid", placeItems: "center", fontWeight: 800 }}>{persona.name.slice(0, 1)}</div>
                            )}
                            <div className="mini-main">
                                <strong>{persona.name} {persona.status === "ARCHIVED" ? "（已归档）" : ""}</strong>
                                <small>
                                    {[persona.industry, persona.voice, persona.style].filter(Boolean).join(" · ") || "未设置行业/音色/风格"}
                                    {persona._count?.tasks ? ` · ${persona._count.tasks} 个内容任务` : ""} · 创建于 {formatDateTime(persona.createdAt)}
                                </small>
                            </div>
                            <div className="account-actions">
                                <button className="table-button" onClick={() => edit(persona)}>编辑</button>
                                {persona.status === "ACTIVE" ? <button className="danger-button" onClick={() => archive(persona)}>归档</button> : <button className="table-button" onClick={() => restore(persona)}>恢复</button>}
                            </div>
                        </div>
                        {persona.positioning || persona.notes ? <p className="topic-excerpt">{[persona.positioning, persona.notes].filter(Boolean).join(" — ")}</p> : null}
                    </div>
                ))}
            </div>
        </div>
    );
}
