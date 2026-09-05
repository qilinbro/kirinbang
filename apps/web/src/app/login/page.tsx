"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
    const router = useRouter();
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setLoading(true);
        setError("");
        const form = new FormData(event.currentTarget);
        try {
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok) {
                setError(payload?.error?.message || "登录失败");
                return;
            }
            router.replace("/accounts");
            router.refresh();
        } catch {
            setError("管理平台暂时不可用，请稍后重试");
        } finally {
            setLoading(false);
        }
    }

    return <main className="login-page"><form className="login-card" onSubmit={submit}><div className="logo">麒</div><p className="kicker">KIRINBANG OPERATIONS</p><h1>登录管理平台</h1><p className="muted">登录后管理已绑定的小红书、微信视频号等媒体平台账号。</p><label>邮箱<input name="email" type="email" required autoComplete="username" /></label><label>密码<input name="password" type="password" required minLength={8} autoComplete="current-password" /></label>{error && <div className="error-box">{error}</div>}<button className="button primary-button" disabled={loading}>{loading ? "登录中..." : "登录"}</button></form></main>;
}
