"use client";

import { FormEvent, useState } from "react";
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
        const response = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: form.get("email"), password: form.get("password") }) });
        const payload = await response.json().catch(() => null);
        setLoading(false);
        if (!response.ok) return setError(payload?.error?.message || "登录失败");
        router.replace("/accounts");
        router.refresh();
    }

    return <main className="login-page"><form className="login-card" onSubmit={submit}><div className="logo">麒</div><p className="kicker">KIRINBANG OPERATIONS</p><h1>登录管理平台</h1><p className="muted">统一管理内容生产、平台账号与运营数据。</p><label>邮箱<input name="email" type="email" required autoComplete="username" /></label><label>密码<input name="password" type="password" required minLength={8} autoComplete="current-password" /></label>{error && <div className="error-box">{error}</div>}<button className="button primary-button" disabled={loading}>{loading ? "登录中..." : "登录"}</button></form></main>;
}
