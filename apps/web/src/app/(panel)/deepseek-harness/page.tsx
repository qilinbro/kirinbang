"use client";

import { Bot, ExternalLink, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import styles from "./page.module.css";

type Config = { status: string; url: string | null; token?: string; fullUrl?: string };
type Health = { ok: boolean; status?: number; latencyMs?: number; reason?: string };

export default function DeepSeekHarnessPage() {
    const [config, setConfig] = useState<Config | null>(null);
    const [health, setHealth] = useState<Health | null>(null);
    const [url, setUrl] = useState("");
    const [token, setToken] = useState("");
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState("");
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setError("");
        try {
            const [configRes, healthRes] = await Promise.all([fetch("/api/harness"), fetch("/api/harness/health")]);
            const configPayload = (await configRes.json().catch(() => null)) as { data?: Config } | null;
            const healthPayload = (await healthRes.json().catch(() => null)) as { data?: Health } | null;
            if (configPayload?.data) {
                setConfig(configPayload.data);
                setUrl(configPayload.data.url || "");
                setToken(configPayload.data.token || "");
            }
            if (healthPayload?.data) setHealth(healthPayload.data);
        } catch {
            setError("读取配置失败");
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    async function save() {
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const response = await fetch("/api/harness", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, token }) });
            const payload = (await response.json().catch(() => null)) as { data?: Config; error?: { message?: string } } | null;
            if (!response.ok) throw new Error(payload?.error?.message || "保存失败");
            setNotice("配置已保存");
            await load();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "保存失败");
        } finally {
            setBusy(false);
        }
    }

    const online = health?.ok;
    const embedUrl = config?.fullUrl || config?.url || "";

    return (
        <main className={`page-content ${styles.page}`}>
            <header className={styles.heading}>
                <div className={styles.identity}>
                    <Bot size={30} aria-hidden="true" />
                    <h1>DeepSeek Harness</h1>
                </div>
                <span className={styles.status}>
                    {config?.status === "configured" ? (online ? `在线${health?.latencyMs ? ` · ${health.latencyMs}ms` : ""}` : online === false ? "离线" : "检测中") : config?.status === "invalid" ? "地址无效" : "待接入"}
                </span>
            </header>

            {error ? <div className="error-box page-error">{error}</div> : null}
            {notice ? <div className="notice page-error">{notice}</div> : null}

            <section className={styles.connection} aria-labelledby="harness-connection">
                <h2 id="harness-connection">服务配置</h2>
                <p role="status">
                    {config?.status === "configured"
                        ? `服务地址 ${config.url}${config.token ? "（含访问令牌）" : ""} · ${online ? "探测正常" : health?.reason || "未探测到服务"}`
                        : "填写本地或远程 dsh 服务地址（`npx @deepseek-ai/dsh web` 启动后默认 http://127.0.0.1:3080，token 见启动日志）。"}
                </p>
                <dl className={styles.details}>
                    <div><dt>服务地址</dt><dd>{config?.url || "未配置"}</dd></div>
                    <div><dt>连接状态</dt><dd>{online === undefined ? "检测中" : online ? `正常（HTTP ${health?.status ?? 200}）` : `不可达（${health?.reason || "未知"}）`}</dd></div>
                </dl>
                <div className={styles.formRow}>
                    <input className="filter-input" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="http://127.0.0.1:3080" />
                    <input className="filter-input" value={token} onChange={(event) => setToken(event.target.value)} placeholder="访问令牌（启动日志里的 token，选填）" />
                    <button className="table-button" type="button" onClick={() => void save()} disabled={busy || !url.trim()}>保存配置</button>
                    <button className="table-button" type="button" onClick={() => void load()}><RefreshCw size={13} aria-hidden="true" /> 重新检测</button>
                </div>
                <div className={styles.actions}>
                    {embedUrl ? (
                        <a className={styles.open} href={embedUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink size={16} aria-hidden="true" />新窗口打开
                        </a>
                    ) : null}
                    <a className={styles.documentation} href="https://deepseek-harness.github.io/deepseek-harness/" target="_blank" rel="noopener noreferrer">
                        官方文档<ExternalLink size={14} aria-hidden="true" />
                    </a>
                </div>
            </section>

            {embedUrl ? (
                <section className={styles.connection} aria-labelledby="harness-workbench">
                    <h2 id="harness-workbench">工作台</h2>
                    <div className={styles.frameWrap}>
                        <iframe src={embedUrl} title="DeepSeek Harness 工作台" />
                    </div>
                    <p className={styles.hint}>DeepSeek 官方 Agent 框架（一切皆插件）。若上方无法加载（服务限制内嵌），请用「新窗口打开」。</p>
                </section>
            ) : null}
        </main>
    );
}
