import { spawn } from "child_process";
import express from "express";
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { chromium } from "playwright";

const port = Number(process.env.PORT || 8620);
const internalToken = process.env.DOWNLOADER_INTERNAL_TOKEN || "";
const dataDir = path.resolve(
  process.env.DATA_DIR || path.join(__dirname, "..", "data"),
);
const downloadDir = path.join(dataDir, "downloads");
const ytDlp = process.env.YT_DLP_PATH || "yt-dlp";
const mediaParserUrl = (process.env.MEDIA_PARSER_URL || "").replace(/\/$/, "");
const settingsFile = path.join(dataDir, "settings.json");
fs.mkdirSync(downloadDir, { recursive: true });

type Job = {
  id: string;
  status: "queued" | "downloading" | "completed" | "failed";
  progress: number;
  title: string;
  filename?: string;
  error?: string;
  createdAt: string;
};
type LoginPlatform = "douyin" | "doubao" | "yuanbao";
type LoginJob = {
  id: string;
  platform: LoginPlatform;
  status: "waiting" | "success" | "failed";
  error?: string;
  createdAt: string;
};
const jobs = new Map<string, Job>();
const loginJobs = new Map<string, LoginJob>();
const app = express();
app.use(express.json({ limit: "32kb" }));
type Settings = {
  mediaParserUrl?: string;
  douyinCookie?: string;
  doubaoCookie?: string;
  yuanbaoCookie?: string;
};
function readSettings(): Settings {
  try {
    return JSON.parse(fs.readFileSync(settingsFile, "utf8"));
  } catch {
    return {};
  }
}
function saveSettings(settings: Settings) {
  fs.mkdirSync(dataDir, { recursive: true });
  const temp = `${settingsFile}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(settings, null, 2), "utf8");
  fs.renameSync(temp, settingsFile);
}
function mask(value?: string) {
  if (!value) return "";
  return value.length <= 8 ? "••••••••" : `••••${value.slice(-4)}`;
}
const loginConfig: Record<
  LoginPlatform,
  { url: string; names: string[]; field: keyof Settings }
> = {
  douyin: {
    url: "https://www.douyin.com/",
    names: ["sessionid"],
    field: "douyinCookie",
  },
  doubao: {
    url: "https://www.doubao.com/chat/",
    names: ["sessionid_ss"],
    field: "doubaoCookie",
  },
  yuanbao: {
    url: "https://yuanbao.tencent.com/",
    names: ["hy_user", "hy_token"],
    field: "yuanbaoCookie",
  },
};

async function syncParser(settings: Settings) {
  const parserUrl = (settings.mediaParserUrl || mediaParserUrl).replace(
    /\/$/,
    "",
  );
  if (!parserUrl) return;
  await fetch(`${parserUrl}/api/internal/config`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${internalToken}`,
    },
    body: JSON.stringify({
      DOUYIN_COOKIE: settings.douyinCookie || process.env.DOUYIN_COOKIE || "",
      DOUBAO_COOKIE: settings.doubaoCookie || process.env.DOUBAO_COOKIE || "",
      YUANBAO_COOKIE:
        settings.yuanbaoCookie || process.env.YUANBAO_COOKIE || "",
    }),
    signal: AbortSignal.timeout(5000),
  });
}

async function browserLogin(job: LoginJob) {
  const config = loginConfig[job.platform];
  const profileDir = path.join(dataDir, "profiles", job.platform);
  fs.mkdirSync(profileDir, { recursive: true });
  const context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    viewport: { width: 1180, height: 820 },
    args: ["--disable-blink-features=AutomationControlled"],
  });
  try {
    const page = context.pages()[0] || (await context.newPage());
    await page.goto(config.url, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    const deadline = Date.now() + 300000;
    while (Date.now() < deadline) {
      const cookies = await context.cookies();
      if (
        config.names.every((name) =>
          cookies.some((cookie) => cookie.name === name && cookie.value),
        )
      ) {
        const relevant = cookies.filter((cookie) =>
          cookie.domain.includes(
            new URL(config.url).hostname.split(".").slice(-2).join("."),
          ),
        );
        const settings = readSettings();
        settings[config.field] = relevant
          .map((cookie) => `${cookie.name}=${cookie.value}`)
          .join("; ");
        saveSettings(settings);
        await syncParser(settings).catch(() => {});
        job.status = "success";
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    throw new Error("登录超时，请重新发起登录");
  } finally {
    await context.close().catch(() => {});
  }
}

function validUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function run(args: string[]) {
  return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(ytDlp, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve({ stdout, stderr })
        : reject(new Error(stderr.trim() || `yt-dlp 退出码 ${code}`)),
    );
  });
}

function requireToken(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (!internalToken)
    return res
      .status(503)
      .json({ success: false, error: "下载服务未配置内部令牌" });
  if (req.header("authorization") !== `Bearer ${internalToken}`)
    return res.status(401).json({ success: false, error: "未授权" });
  next();
}

async function parseDomestic(url: string) {
  const settings = readSettings();
  const parserUrl = (settings.mediaParserUrl || mediaParserUrl).replace(
    /\/$/,
    "",
  );
  if (!parserUrl) return null;
  try {
    const response = await fetch(`${parserUrl}/api/parse`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: url }),
      signal: AbortSignal.timeout(30000),
    });
    const payload: any = await response.json();
    return response.ok && payload?.succ && payload?.data?.video_url
      ? payload.data
      : null;
  } catch {
    return null;
  }
}

app.get("/health", (_req, res) =>
  res.json({
    ok: true,
    service: "kirinbang-media-downloader",
    domesticParser: Boolean(mediaParserUrl),
  }),
);
app.use("/api", requireToken);

app.get("/api/settings", async (_req, res) => {
  const settings = readSettings();
  const parserUrl = (settings.mediaParserUrl || mediaParserUrl).replace(
    /\/$/,
    "",
  );
  let parserOnline = false;
  try {
    parserOnline =
      Boolean(parserUrl) &&
      (
        await fetch(`${parserUrl}/api/health`, {
          signal: AbortSignal.timeout(3000),
        })
      ).ok;
  } catch {}
  let ytDlpAvailable = false;
  try {
    await run(["--version"]);
    ytDlpAvailable = true;
  } catch {}
  res.json({
    success: true,
    data: {
      mediaParserUrl: parserUrl,
      parserOnline,
      ytDlpAvailable,
      cookies: {
        douyin: mask(settings.douyinCookie || process.env.DOUYIN_COOKIE),
        doubao: mask(settings.doubaoCookie || process.env.DOUBAO_COOKIE),
        yuanbao: mask(settings.yuanbaoCookie || process.env.YUANBAO_COOKIE),
      },
    },
  });
});

app.put("/api/settings", async (req, res) => {
  const current = readSettings();
  const next: Settings = { ...current };
  if (typeof req.body?.mediaParserUrl === "string") {
    const value = req.body.mediaParserUrl.trim();
    if (value && !validUrl(value))
      return res
        .status(400)
        .json({ success: false, error: "国内解析器地址无效" });
    next.mediaParserUrl = value;
  }
  for (const [field, key] of [
    ["douyinCookie", "douyinCookie"],
    ["doubaoCookie", "doubaoCookie"],
    ["yuanbaoCookie", "yuanbaoCookie"],
  ] as const)
    if (typeof req.body?.[field] === "string" && req.body[field].trim())
      next[key] = req.body[field].trim();
  if (Array.isArray(req.body?.clear))
    for (const key of req.body.clear)
      if (["douyinCookie", "doubaoCookie", "yuanbaoCookie"].includes(key))
        delete next[key as keyof Settings];
  saveSettings(next);
  await syncParser(next).catch(() => {});
  res.json({ success: true });
});

app.post("/api/logins", (req, res) => {
  const platform = req.body?.platform as LoginPlatform;
  if (!loginConfig[platform])
    return res.status(400).json({ success: false, error: "不支持的登录平台" });
  const active = [...loginJobs.values()].find(
    (item) => item.platform === platform && item.status === "waiting",
  );
  if (active)
    return res
      .status(409)
      .json({ success: false, error: "该平台已有登录窗口，请先完成登录" });
  const job: LoginJob = {
    id: randomUUID(),
    platform,
    status: "waiting",
    createdAt: new Date().toISOString(),
  };
  loginJobs.set(job.id, job);
  void browserLogin(job).catch((error) => {
    job.status = "failed";
    job.error = error instanceof Error ? error.message : "浏览器登录失败";
  });
  res.status(202).json({ success: true, data: job });
});
app.get("/api/logins/:id", (req, res) => {
  const job = loginJobs.get(req.params.id);
  if (!job)
    return res
      .status(404)
      .json({ success: false, error: "登录任务不存在或服务已重启" });
  res.json({ success: true, data: job });
});

app.post("/api/resolve", async (req, res) => {
  if (!validUrl(req.body?.url))
    return res
      .status(400)
      .json({ success: false, error: "请输入有效的 HTTP/HTTPS 视频链接" });
  try {
    const domestic = await parseDomestic(req.body.url);
    if (domestic)
      return res.json({
        success: true,
        data: {
          title: domestic.title || "未命名视频",
          uploader: domestic.author?.nickname || "",
          duration: domestic.duration || 0,
          thumbnail: domestic.cover_url || "",
          webpageUrl: req.body.url,
          platform: domestic.platform || "国内平台",
          formats: [
            {
              id: "domestic-best",
              label: "原始视频",
              ext: "mp4",
              resolution: "原画",
              filesize: null,
              hasVideo: true,
              hasAudio: true,
            },
          ],
        },
      });
    const { stdout } = await run([
      "--dump-single-json",
      "--no-playlist",
      "--no-warnings",
      req.body.url,
    ]);
    const info = JSON.parse(stdout);
    const formats = (Array.isArray(info.formats) ? info.formats : [])
      .filter(
        (item: any) =>
          item.url && (item.vcodec !== "none" || item.acodec !== "none"),
      )
      .map((item: any) => ({
        id: String(item.format_id),
        label: item.format_note || item.format || item.ext,
        ext: item.ext,
        resolution:
          item.resolution || (item.height ? `${item.height}p` : "音频"),
        filesize: item.filesize || item.filesize_approx || null,
        hasVideo: item.vcodec !== "none",
        hasAudio: item.acodec !== "none",
      }))
      .slice(-40)
      .reverse();
    res.json({
      success: true,
      data: {
        title: info.title || "未命名视频",
        uploader: info.uploader || info.channel || "",
        duration: info.duration || 0,
        thumbnail: info.thumbnail || "",
        webpageUrl: info.webpage_url || req.body.url,
        formats,
      },
    });
  } catch (error) {
    res
      .status(422)
      .json({
        success: false,
        error:
          error instanceof Error ? error.message.slice(0, 500) : "解析失败",
      });
  }
});

app.post("/api/downloads", (req, res) => {
  if (!validUrl(req.body?.url))
    return res
      .status(400)
      .json({ success: false, error: "请输入有效视频链接" });
  const id = randomUUID();
  const title =
    typeof req.body?.title === "string"
      ? req.body.title.slice(0, 200)
      : "视频下载";
  const job: Job = {
    id,
    title,
    status: "queued",
    progress: 0,
    createdAt: new Date().toISOString(),
  };
  jobs.set(id, job);
  const format =
    typeof req.body?.formatId === "string" &&
    /^[a-zA-Z0-9+._-]{1,80}$/.test(req.body.formatId)
      ? req.body.formatId
      : "best[ext=mp4]/best";
  const output = path.join(downloadDir, `${id}-%(title).120B.%(ext)s`);
  void parseDomestic(req.body.url)
    .then((domestic) => {
      const args = [
        "--no-playlist",
        "--newline",
        "--restrict-filenames",
        "-o",
        output,
      ];
      if (!domestic) args.push("--merge-output-format", "mp4", "-f", format);
      args.push(domestic?.video_url || req.body.url);
      const child = spawn(ytDlp, args, { windowsHide: true });
      job.status = "downloading";
      let stderr = "";
      child.stdout.on("data", (chunk) => {
        const text = chunk.toString();
        const match = text.match(/\[download\]\s+([0-9.]+)%/);
        if (match) job.progress = Math.min(99, Number(match[1]));
      });
      child.stderr.on("data", (chunk) => {
        stderr = (stderr + chunk.toString()).slice(-1000);
      });
      child.on("error", (error) => {
        job.status = "failed";
        job.error = error.message;
      });
      child.on("close", (code) => {
        if (code !== 0) {
          job.status = "failed";
          job.error = stderr.trim() || `yt-dlp 退出码 ${code}`;
          return;
        }
        const file = fs
          .readdirSync(downloadDir)
          .find((name) => name.startsWith(`${id}-`));
        job.status = file ? "completed" : "failed";
        job.progress = file ? 100 : job.progress;
        job.filename = file;
        if (!file) job.error = "下载完成但未找到输出文件";
      });
    })
    .catch((error) => {
      job.status = "failed";
      job.error = error instanceof Error ? error.message : "创建下载任务失败";
    });
  res.status(202).json({ success: true, data: job });
});

app.get("/api/downloads/:id", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job)
    return res
      .status(404)
      .json({ success: false, error: "下载任务不存在或服务已重启" });
  res.json({ success: true, data: job });
});
app.get("/api/downloads/:id/file", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job?.filename || job.status !== "completed")
    return res.status(404).json({ success: false, error: "文件尚未就绪" });
  res.download(path.join(downloadDir, job.filename));
});

app.listen(port, () =>
  console.log(`kirinbang media-downloader: http://127.0.0.1:${port}`),
);
