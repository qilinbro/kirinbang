"use client";

import { useEffect, useState } from "react";
type Format = {
  id: string;
  label: string;
  ext: string;
  resolution: string;
  filesize: number | null;
  hasVideo: boolean;
  hasAudio: boolean;
};
type Media = {
  title: string;
  uploader: string;
  duration: number;
  thumbnail: string;
  webpageUrl: string;
  platform?: string;
  formats: Format[];
};
type Job = {
  id: string;
  status: "queued" | "downloading" | "completed" | "failed";
  progress: number;
  error?: string;
};
type Settings = {
  mediaParserUrl: string;
  parserOnline: boolean;
  ytDlpAvailable: boolean;
  cookies: { douyin: string; doubao: string; yuanbao: string };
};
type LoginJob = {
  id: string;
  platform: string;
  status: "waiting" | "success" | "failed";
  error?: string;
};
type Payload<T> = {
  success?: boolean;
  data?: T;
  error?: string | { message?: string };
};
function message<T>(payload: Payload<T> | null, fallback: string) {
  return typeof payload?.error === "string"
    ? payload.error
    : payload?.error?.message || fallback;
}
function size(value: number | null) {
  return value ? `${(value / 1024 / 1024).toFixed(1)} MB` : "大小未知";
}
function duration(value: number) {
  const minutes = Math.floor(value / 60);
  return `${minutes}:${String(Math.floor(value % 60)).padStart(2, "0")}`;
}

export default function DownloaderPage() {
  const [url, setUrl] = useState("");
  const [media, setMedia] = useState<Media | null>(null);
  const [formatId, setFormatId] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [parserUrl, setParserUrl] = useState("");
  const [douyinCookie, setDouyinCookie] = useState("");
  const [doubaoCookie, setDoubaoCookie] = useState("");
  const [yuanbaoCookie, setYuanbaoCookie] = useState("");
  const [saved, setSaved] = useState("");
  const [loginJob, setLoginJob] = useState<LoginJob | null>(null);
  const loadSettings = async () => {
    const response = await fetch("/api/downloader/settings");
    const payload = (await response
      .json()
      .catch(() => null)) as Payload<Settings> | null;
    if (payload?.data) {
      setSettings(payload.data);
      setParserUrl(payload.data.mediaParserUrl);
    }
  };
  useEffect(() => {
    void loadSettings();
  }, []);
  async function saveSettings(clear: string[] = []) {
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const response = await fetch("/api/downloader/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mediaParserUrl: parserUrl,
          douyinCookie,
          doubaoCookie,
          yuanbaoCookie,
          clear,
        }),
      });
      const payload = (await response
        .json()
        .catch(() => null)) as Payload<unknown> | null;
      if (!response.ok) throw new Error(message(payload, "保存配置失败"));
      setDouyinCookie("");
      setDoubaoCookie("");
      setYuanbaoCookie("");
      setSaved("配置已保存并同步到解析器");
      await loadSettings();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存配置失败");
    } finally {
      setBusy(false);
    }
  }
  async function startLogin(platform: "douyin" | "doubao" | "yuanbao") {
    setError("");
    setSaved("");
    try {
      const response = await fetch("/api/downloader/logins", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ platform }),
      });
      const payload = (await response
        .json()
        .catch(() => null)) as Payload<LoginJob> | null;
      if (!response.ok || !payload?.data)
        throw new Error(message(payload, "无法启动登录窗口"));
      setLoginJob(payload.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法启动登录窗口");
    }
  }
  useEffect(() => {
    if (!loginJob || loginJob.status !== "waiting") return;
    const timer = window.setInterval(async () => {
      const response = await fetch(`/api/downloader/logins/${loginJob.id}`);
      const payload = (await response
        .json()
        .catch(() => null)) as Payload<LoginJob> | null;
      if (!payload?.data) return;
      setLoginJob(payload.data);
      if (payload.data.status === "success") {
        setSaved("登录成功，Cookie 已自动保存并同步");
        void loadSettings();
      }
      if (payload.data.status === "failed")
        setError(payload.data.error || "浏览器登录失败");
    }, 1200);
    return () => window.clearInterval(timer);
  }, [loginJob]);
  async function resolve() {
    setBusy(true);
    setError("");
    setMedia(null);
    setJob(null);
    try {
      const response = await fetch("/api/downloader/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const payload = (await response
        .json()
        .catch(() => null)) as Payload<Media> | null;
      if (!response.ok || !payload?.data)
        throw new Error(message(payload, "解析失败"));
      setMedia(payload.data);
      setFormatId("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "解析失败");
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    if (!media) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/downloader/downloads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url: media.webpageUrl,
          title: media.title,
          formatId: formatId || undefined,
        }),
      });
      const payload = (await response
        .json()
        .catch(() => null)) as Payload<Job> | null;
      if (!response.ok || !payload?.data)
        throw new Error(message(payload, "创建下载任务失败"));
      setJob(payload.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "创建下载任务失败");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!job || job.status === "completed" || job.status === "failed") return;
    const timer = window.setInterval(async () => {
      const response = await fetch(`/api/downloader/downloads/${job.id}`);
      const payload = (await response
        .json()
        .catch(() => null)) as Payload<Job> | null;
      if (payload?.data) setJob(payload.data);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [job]);
  const formats =
    media?.formats.filter((item) => item.hasVideo && item.hasAudio) || [];
  return (
    <main className="page-content">
      <div className="page-heading">
        <div>
          <p className="kicker">MEDIA TOOL</p>
          <h1>视频解析下载</h1>
          <p>支持小红书、抖音、视频号、快手、B站及通用视频网站。</p>
        </div>
        <button
          className="button secondary-button"
          onClick={() => setShowSettings((value) => !value)}
        >
          解析配置
        </button>
      </div>
      {error && <div className="error-box page-error">{error}</div>}
      {saved && <div className="notice">{saved}</div>}
      {showSettings && (
        <section className="panel parser-settings">
          <div className="browser-login-row">
            <button className="login-provider douyin" onClick={() => void startLogin("douyin")} disabled={loginJob?.status === "waiting"}>
              <strong>抖音浏览器登录</strong><small>自动保存 session Cookie</small>
            </button>
            <button className="login-provider doubao" onClick={() => void startLogin("doubao")} disabled={loginJob?.status === "waiting"}>
              <strong>豆包浏览器登录</strong><small>自动保存 sessionid_ss</small>
            </button>
            <button className="login-provider yuanbao" onClick={() => void startLogin("yuanbao")} disabled={loginJob?.status === "waiting"}>
              <strong>腾讯元宝登录</strong><small>用于视频号解析</small>
            </button>
          </div>
          {loginJob?.status === "waiting" && <div className="login-waiting">浏览器窗口已打开，请在窗口中完成登录。成功后会自动关闭并保存 Cookie。</div>}
          <div className="panel-title">
            <div>
              <h2>解析服务配置</h2>
              <p>Cookie 仅保存在下载服务端，页面不会读取已保存的完整值。</p>
            </div>
            <div className="parser-health">
              <span
                className={
                  settings?.parserOnline ? "health-good" : "health-bad"
                }
              >
                ● 国内解析器{settings?.parserOnline ? "在线" : "离线"}
              </span>
              <span
                className={
                  settings?.ytDlpAvailable ? "health-good" : "health-bad"
                }
              >
                ● yt-dlp {settings?.ytDlpAvailable ? "可用" : "不可用"}
              </span>
            </div>
          </div>
          <label className="field-label">
            国内解析器地址
            <input
              className="filter-input"
              value={parserUrl}
              onChange={(event) => setParserUrl(event.target.value)}
              placeholder="http://127.0.0.1:8051"
            />
          </label>
          <div className="cookie-grid">
            <label className="field-label">
              抖音 Cookie{" "}
              <small>
                {settings?.cookies.douyin
                  ? `已配置 ${settings.cookies.douyin}`
                  : "未配置，普通视频通常不需要"}
              </small>
              <textarea
                value={douyinCookie}
                onChange={(event) => setDouyinCookie(event.target.value)}
                placeholder="留空保留原值"
              />
            </label>
            <label className="field-label">
              豆包 Cookie{" "}
              <small>
                {settings?.cookies.doubao
                  ? `已配置 ${settings.cookies.doubao}`
                  : "未配置"}
              </small>
              <textarea
                value={doubaoCookie}
                onChange={(event) => setDoubaoCookie(event.target.value)}
                placeholder="sessionid_ss=..."
              />
            </label>
            <label className="field-label">
              视频号 · 腾讯元宝 Cookie{" "}
              <small>
                {settings?.cookies.yuanbao
                  ? `已配置 ${settings.cookies.yuanbao}`
                  : "未配置，视频号通常需要"}
              </small>
              <textarea
                value={yuanbaoCookie}
                onChange={(event) => setYuanbaoCookie(event.target.value)}
                placeholder="hy_user=...; hy_token=..."
              />
            </label>
          </div>
          <div className="settings-actions">
            <button
              className="button primary"
              onClick={() => void saveSettings()}
              disabled={busy}
            >
              保存配置
            </button>
            <button
              className="table-button"
              onClick={() => void loadSettings()}
            >
              检测服务
            </button>
            {settings?.cookies.yuanbao && (
              <button
                className="danger-button"
                onClick={() => void saveSettings(["yuanbaoCookie"])}
              >
                清除视频号 Cookie
              </button>
            )}
          </div>
        </section>
      )}
      <section className="panel downloader-form">
        <label className="field-label" htmlFor="media-url">
          视频链接
        </label>
        <div className="download-url-row">
          <input
            id="media-url"
            className="filter-input"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && url.trim()) void resolve();
            }}
            placeholder="https://..."
          />
          <button
            className="button primary"
            onClick={() => void resolve()}
            disabled={busy || !url.trim()}
          >
            {busy && !job ? "解析中..." : "解析视频"}
          </button>
        </div>
        <p className="download-legal">
          请仅下载你拥有版权或已获授权的内容，并遵守来源网站条款。
        </p>
      </section>
      {media && (
        <section className="panel media-result">
          {media.thumbnail ? (
            <img
              className="media-thumbnail"
              src={media.thumbnail}
              alt="视频封面"
            />
          ) : (
            <div className="media-thumbnail media-placeholder">VIDEO</div>
          )}
          <div className="media-info">
            <span>
              {media.uploader || "未知作者"} · {duration(media.duration)}
            </span>
            <h2>{media.title}</h2>
            <label className="field-label">
              下载格式
              <select
                className="account-select media-format"
                value={formatId}
                onChange={(event) => setFormatId(event.target.value)}
              >
                <option value="">最佳兼容格式</option>
                {formats.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.resolution} · {item.ext.toUpperCase()} · 含音频 ·{" "}
                    {size(item.filesize)}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="button primary"
              onClick={() => void download()}
              disabled={busy}
            >
              开始下载
            </button>
          </div>
        </section>
      )}
      {job && (
        <section className="panel download-job">
          <div>
            <strong>
              {job.status === "completed"
                ? "下载完成"
                : job.status === "failed"
                  ? "下载失败"
                  : "正在下载"}
            </strong>
            <span>
              {job.status === "downloading"
                ? `${job.progress.toFixed(1)}%`
                : job.status === "queued"
                  ? "等待开始"
                  : job.error || "文件已就绪"}
            </span>
          </div>
          <div className="download-progress">
            <i style={{ width: `${job.progress}%` }} />
          </div>
          {job.status === "completed" && (
            <a
              className="button"
              href={`/api/downloader/downloads/${job.id}/file`}
            >
              保存文件
            </a>
          )}
        </section>
      )}
    </main>
  );
}
