"use client";

import { Bot, ExternalLink, LoaderCircle, RefreshCw, Save, Settings2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./page.module.css";
import { harnessBrowserUrl } from "@/lib/harness-browser-url";

type Config = { status: string; url: string | null; token?: string; fullUrl?: string };
type Health = { ok: boolean; status?: number; latencyMs?: number; reason?: string };

export default function DeepSeekHarnessPage() {
    const [config, setConfig] = useState<Config | null>(null);
    const [health, setHealth] = useState<Health | null>(null);
    const [url, setUrl] = useState("");
    const [token, setToken] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [settings, setSettings] = useState(false);
    const [notice, setNotice] = useState("");
    const [error, setError] = useState("");
    const [frameKey, setFrameKey] = useState(0);
    const [frameLoaded, setFrameLoaded] = useState(false);
    const requestSequence = useRef(0);

    const load = useCallback(async () => {
        const sequence = ++requestSequence.current;
        setLoading(true); setError("");
        try {
            const [configRes, healthRes] = await Promise.all([fetch("/api/harness", { cache: "no-store" }), fetch("/api/harness/health", { cache: "no-store" })]);
            const [configPayload, healthPayload] = await Promise.all([configRes.json(), healthRes.json()]);
            if (sequence !== requestSequence.current) return;
            if (!configRes.ok || !healthRes.ok) throw new Error(configPayload.error?.message || healthPayload.error?.message || "工作台连接失败");
            setConfig(configPayload.data); setHealth(healthPayload.data);
            setUrl(configPayload.data.url || ""); setToken(configPayload.data.token || "");
            if (configPayload.data.status !== "configured") setSettings(true);
        } catch (cause) {
            if (sequence === requestSequence.current) { setHealth(null); setError(cause instanceof Error ? cause.message : "工作台连接失败"); }
        } finally { if (sequence === requestSequence.current) setLoading(false); }
    }, []);
    useEffect(() => { void load(); return () => { requestSequence.current++; }; }, [load]);
    async function save(event: FormEvent) {
        event.preventDefault(); setSaving(true); setError(""); setNotice("");
        try {
            const response = await fetch("/api/harness", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, token }) });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error?.message || "保存失败");
            await load(); setNotice("连接配置已保存"); setSettings(false); setFrameLoaded(false); setFrameKey(value => value + 1);
        } catch (cause) { setError(cause instanceof Error ? cause.message : "保存失败"); }
        finally { setSaving(false); }
    }
    const online = health?.ok === true && !error;
    const embedUrl = harnessBrowserUrl(config?.fullUrl || config?.url || "", typeof window === "undefined" ? "" : window.location.hostname);
    const stateLabel = loading ? "连接中" : config?.status === "invalid" ? "地址无效" : config?.status !== "configured" ? "待连接" : online ? "已连接" : "连接异常";
    function reload() { setFrameLoaded(false); setFrameKey(value => value + 1); void load(); }

    return (
        <main className={styles.page}>
            <header className={styles.header}>
                <div className={styles.identity}><span className={styles.mark} aria-hidden="true">麒</span><div><h1>麒麟帮 AI 工作台</h1><p>KIRINBANG <span>内容获客系统</span></p></div></div>
                <div className={styles.tools}>
                    <span className={styles.status} data-online={online} role="status"><i />{stateLabel}</span>
                    <button className={styles.icon} title="重新连接" aria-label="重新连接" onClick={reload} disabled={loading || saving}><RefreshCw size={17} /></button>
                    <button className={styles.icon} title="连接设置" aria-label="连接设置" aria-expanded={settings} aria-controls="harness-settings" onClick={() => setSettings(value => !value)}><Settings2 size={17} /></button>
                    {online && embedUrl ? <a className={styles.icon} href={embedUrl} title="独立窗口" aria-label="独立窗口" target="_blank" rel="noopener noreferrer"><ExternalLink size={17} /></a> : null}
                </div>
            </header>
            {error ? <div className={styles.error} role="alert">{error}</div> : null}
            {notice ? <div className={styles.notice} role="status">{notice}</div> : null}
            {settings ? <section className={styles.settings} id="harness-settings" aria-labelledby="connection-title">
                <div className={styles.sectionHeading}><h2 id="connection-title">工作台连接</h2><button className={styles.icon} aria-label="关闭连接设置" title="关闭" onClick={() => setSettings(false)}><X size={16} /></button></div>
                <form className={styles.form} onSubmit={save}>
                    <label>服务地址<input type="url" required value={url} onChange={event => setUrl(event.target.value)} placeholder="http://127.0.0.1:3080" disabled={saving} /></label>
                    <label>访问令牌<input type="password" autoComplete="off" value={token} onChange={event => setToken(event.target.value)} placeholder="访问令牌" disabled={saving} /></label>
                    <button className={styles.primary} type="submit" disabled={saving || loading || !url.trim()}><Save size={15} />{saving ? "保存中" : "保存连接"}</button>
                </form>
                <div className={styles.connectionMeta}><span>{config?.url || "服务未配置"}</span><span>{health?.ok ? `响应 ${health.latencyMs ?? 0} ms` : health?.reason || "尚未连接"}</span></div>
            </section> : null}
            <section className={styles.workbench} aria-label="麒麟帮智能会话">
                {online && embedUrl ? <>
                    {!frameLoaded ? <div className={styles.frameLoading}><LoaderCircle size={20} className={styles.spinning} /><span>正在打开工作台</span></div> : null}
                    <iframe key={frameKey} src={embedUrl} title="麒麟帮 AI 工作台" onLoad={() => setFrameLoaded(true)} allow="clipboard-write" />
                </> : <div className={styles.empty}><Bot size={36} /><h2>{loading ? "正在连接工作台" : "工作台尚未就绪"}</h2><p>{loading ? "麒麟帮 AI 工作台" : health?.reason || "请检查服务状态与连接配置"}</p>{!loading ? <button className={styles.primary} onClick={() => setSettings(true)}><Settings2 size={15} />连接设置</button> : null}</div>}
            </section>
            <footer className={styles.footer}><span>麒麟帮 · AI 工作台</span><a href="https://github.com/deepseek-ai/deepseek-harness" target="_blank" rel="noopener noreferrer">Powered by DeepSeek Harness <ExternalLink size={12} /></a></footer>
        </main>
    );
}
