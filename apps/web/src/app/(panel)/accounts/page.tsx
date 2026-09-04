"use client";

import { useCallback, useEffect, useState } from "react";

type Account = { id: string; platform: string; uid: string; nickname: string; avatar?: string; fansCount: number; status: string; loginTime: string; cookieCount: number };
type Platform = { id: string; name: string; capabilities: string[]; available?: boolean };
type PublisherPayload<T> = { success?: boolean; data?: T; error?: string | { message?: string } };
type LoginJob = { id: string; status: 'waiting' | 'success' | 'failed'; error?: string };

const platformName: Record<string, string> = { xiaohongshu: "小红书", shipinhao: "微信视频号" };

function errorMessage(payload: PublisherPayload<unknown> | null, fallback: string) {
    if (typeof payload?.error === "string") return payload.error;
    return payload?.error?.message || fallback;
}

function formatLoginTime(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "未知" : date.toLocaleString("zh-CN");
}

export default function AccountsPage() {
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [platforms, setPlatforms] = useState<Platform[]>([]);
    const [online, setOnline] = useState<boolean | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const statusResponse = await fetch("/api/publisher/status");
            const statusPayload = await statusResponse.json().catch(() => null) as { data?: { online?: boolean } } | null;
            const isOnline = statusResponse.ok && Boolean(statusPayload?.data?.online);
            setOnline(isOnline);
            if (!isOnline) {
                setAccounts([]);
                setPlatforms([]);
                setError("发布服务当前不可用，请启动 publisher 后重试。");
                return;
            }

            const [accountResponse, platformResponse] = await Promise.all([fetch("/api/publisher/accounts"), fetch("/api/publisher/platforms")]);
            const [accountPayload, platformPayload] = await Promise.all([
                accountResponse.json().catch(() => null) as Promise<PublisherPayload<Account[]> | null>,
                platformResponse.json().catch(() => null) as Promise<PublisherPayload<Platform[]> | null>,
            ]);
            if (!accountResponse.ok) throw new Error(errorMessage(accountPayload, "读取账号失败"));
            if (!platformResponse.ok) throw new Error(errorMessage(platformPayload, "读取平台失败"));
            setAccounts(Array.isArray(accountPayload?.data) ? accountPayload.data : []);
            setPlatforms(Array.isArray(platformPayload?.data) ? platformPayload.data : []);
        } catch (cause) {
            setOnline(false);
            setAccounts([]);
            setPlatforms([]);
            setError(cause instanceof Error ? cause.message : "发布服务不可用");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void load(); }, [load]);

    async function login(platform: string) {
        setBusy(platform);
        setError("");
        try {
            const response = await fetch("/api/publisher/accounts/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ platform, timeoutSec: 180 }) });
            const payload = await response.json().catch(() => null) as PublisherPayload<unknown> | null;
            if (!response.ok) throw new Error(errorMessage(payload, "扫码登录失败"));
            const job = payload?.data as LoginJob | undefined;
            if (!job?.id) throw new Error("登录任务创建失败");
            while (true) {
                await new Promise((resolve) => window.setTimeout(resolve, 1500));
                const statusResponse = await fetch(`/api/publisher/accounts/login/${job.id}`);
                const statusPayload = await statusResponse.json().catch(() => null) as PublisherPayload<LoginJob> | null;
                if (!statusResponse.ok) throw new Error(errorMessage(statusPayload, "读取登录状态失败"));
                const current = statusPayload?.data;
                if (current?.status === 'success') { await load(); break; }
                if (current?.status === 'failed') throw new Error(current.error || "扫码登录失败");
            }
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "扫码登录失败");
        } finally {
            setBusy("");
        }
    }

    async function check(account: Account) {
        setBusy(account.id);
        setError("");
        try {
            const response = await fetch(`/api/publisher/accounts/${account.id}/check`, { method: "POST" });
            const payload = await response.json().catch(() => null) as PublisherPayload<unknown> | null;
            if (!response.ok) throw new Error(errorMessage(payload, "登录态检查失败"));
            await load();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "登录态检查失败");
        } finally {
            setBusy("");
        }
    }

    async function remove(account: Account) {
        if (!window.confirm(`确认移除账号「${account.nickname}」？`)) return;
        setBusy(account.id);
        setError("");
        try {
            const response = await fetch(`/api/publisher/accounts/${account.id}`, { method: "DELETE" });
            const payload = await response.json().catch(() => null) as PublisherPayload<unknown> | null;
            if (!response.ok || payload?.success === false) throw new Error(errorMessage(payload, "移除账号失败"));
            await load();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "移除账号失败");
        } finally {
            setBusy("");
        }
    }

    return <main className="page-content">
        <div className="page-heading"><div><p className="kicker">ACCOUNT CONTROL</p><h1>账号管理</h1><p>连接平台账号，检查登录状态。页面不会显示演示账号。</p></div><button className="button secondary-button" onClick={() => void load()} disabled={loading}>↻ 刷新</button></div>
        {error && <div className="error-box page-error">{error}</div>}
        <section className="status-strip"><span className={online ? "status-dot online" : "status-dot"}></span><div><strong>{online ? "发布服务在线" : online === false ? "发布服务离线" : "正在检查发布服务"}</strong><small>{online ? "以下内容来自 publisher 实时接口" : "未连接时不展示任何替代或模拟数据"}</small></div></section>
        <section className="panel account-manager">
            <div className="panel-title"><div><h2>已托管账号</h2><p>扫码凭据保存在 publisher 服务端，不返回浏览器。</p></div>{online && <span className="count-badge">{accounts.length} 个账号</span>}</div>
            {loading ? <div className="empty-state">正在读取账号...</div> : !online ? <div className="empty-state"><strong>无法读取账号</strong><span>启动发布服务后点击刷新。</span></div> : accounts.length === 0 ? <div className="empty-state"><strong>还没有托管账号</strong><span>请从下方选择实际可用的平台并扫码绑定。</span></div> : <div className="account-table">{accounts.map(account => <div className="account-record" key={account.id}><div className={`account-logo ${account.platform}`}>{account.platform === "xiaohongshu" ? "书" : "视"}</div><div className="account-meta"><strong>{platformName[account.platform] || account.platform} · {account.nickname}</strong><small>粉丝 {account.fansCount || 0} · Cookie {account.cookieCount || 0} 项 · 登录于 {formatLoginTime(account.loginTime)}</small></div><span className={account.status === "usable" ? "health-good" : "health-bad"}>● {account.status === "usable" ? "可用" : "已失效"}</span><button className="table-button" onClick={() => void check(account)} disabled={busy === account.id}>{busy === account.id ? "检查中" : "检查登录"}</button><button className="danger-button" onClick={() => void remove(account)} disabled={busy === account.id}>移除</button></div>)}</div>}
            {online && platforms.length > 0 && <div className="bind-grid">{platforms.map(platform => <button className="bind-card" key={platform.id} onClick={() => void login(platform.id)} disabled={platform.available === false || Boolean(busy)}><span className={`bind-icon ${platform.id}`}>{platform.id === "xiaohongshu" ? "书" : "视"}</span><span><strong>绑定{platform.name}</strong><small>{busy === platform.id ? "等待扫码登录完成..." : platform.available === false ? "当前服务配置不可用" : "打开平台登录页扫码"}</small></span><b>＋</b></button>)}</div>}
        </section>
    </main>;
}
