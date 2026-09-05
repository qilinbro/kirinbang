/**
 * 即梦 Seedance 视频网关
 *
 * 画布（infinite-canvas）的视频调用采用 OpenAI 风格接口：
 *   POST {base}/videos        multipart 表单（model/prompt/seconds/size/first_frame...）
 *   GET  {base}/videos/{id}   轮询，返回 {id, status, url|content.video_url}
 *
 * 火山方舟 Seedance 实际是异步任务接口：
 *   POST {base}/contents/generations/tasks    JSON（model/content[]）
 *   GET  {base}/contents/generations/tasks/{id}
 *
 * 本服务做双向转换，密钥保存在服务端 .env（不进浏览器）。
 */
import express from 'express';
import multer from 'multer';
import axios from 'axios';
import { CONFIG } from './config';

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

// CORS：画布（:8090）跨端口调用
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

const ark = axios.create({
  baseURL: CONFIG.arkBaseUrl,
  headers: { Authorization: `Bearer ${CONFIG.arkApiKey}` },
  timeout: 60000,
  validateStatus: () => true,
});

function arkError(e: any): string {
  return (
    e?.response?.data?.error?.message ||
    e?.response?.data?.message ||
    e?.message ||
    String(e)
  );
}

/** "1280x720" -> "16:9" */
function ratioFromSize(size?: string): string {
  if (!size) return '16:9';
  const [w, h] = size.toLowerCase().split('x').map((n) => parseInt(n, 10));
  if (!w || !h) return '16:9';
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const d = gcd(w, h) || 1;
  return `${w / d}:${h / d}`;
}

/** resolution_name("720") / size 高度 -> "720p" */
function resolutionFrom(resolutionName?: string, size?: string): string {
  if (resolutionName) {
    const n = parseInt(String(resolutionName), 10);
    if (n) return `${n}p`;
  }
  if (size) {
    const h = parseInt(size.toLowerCase().split('x')[1], 10);
    if (h) return `${Math.round(h / 2) * 2}p`;
  }
  return '720p';
}

function field(req: express.Request, key: string): string {
  const v = (req.body as any)?.[key];
  return Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '');
}

/** 创建视频任务（画布 -> 方舟） */
app.post('/v1/videos', upload.any(), async (req, res) => {
  if (!CONFIG.arkApiKey) {
    res.status(500).json({ error: { message: 'ARK_API_KEY 未配置（services/video-gateway/.env）' } });
    return;
  }
  try {
    const model = field(req, 'model') || CONFIG.defaultModel;
    const prompt = field(req, 'prompt') || '高质量短视频';
    const duration = Math.min(
      Math.max(parseInt(field(req, 'seconds') || '5', 10) || 5, 1),
      CONFIG.maxSeconds,
    );
    const watermark = field(req, 'watermark') === 'true';
    const generateAudio = field(req, 'generate_audio') !== 'false'; // Seedance 2.0 音画同生，默认开

    const content: any[] = [
      {
        type: 'text',
        text: prompt,
        duration,
        resolution: resolutionFrom(field(req, 'resolution_name'), field(req, 'size')),
        ratio: ratioFromSize(field(req, 'size')),
        watermark,
        generate_audio: generateAudio,
      },
    ];

    // 参考图（首帧/尾帧/多图参考）
    // Agent Plan 当前不接受 content.role；普通方舟的 Seedance 2.0 才尝试发送。
    const supportsRole = /seedance-2/.test(model) && !/\/api\/plan\/v3\/?$/.test(CONFIG.arkBaseUrl);
    const files = (req.files as Express.Multer.File[] | undefined) || [];
    for (const file of files) {
      if (file.fieldname === 'video[]' || file.fieldname === 'audio[]') continue; // v1 暂不透传视频/音频参考
      const role = !supportsRole
        ? undefined
        : file.fieldname === 'first_frame'
          ? ['first_frame']
          : file.fieldname === 'last_frame'
            ? ['last_frame']
            : undefined;
      content.push({
        type: 'image_url',
        image_url: {
          url: `data:${file.mimetype || 'image/png'};base64,${file.buffer.toString('base64')}`,
        },
        ...(role ? { role } : {}),
      });
    }

    let created = await ark.post('/contents/generations/tasks', { model, content });
    const invalidRole =
      created.status >= 400 &&
      /content\.role.*not valid/i.test(arkError({ response: created })) &&
      content.some((item) => item.role);
    if (invalidRole) {
      const contentWithoutRole = content.map(({ role: _role, ...item }) => item);
      created = await ark.post('/contents/generations/tasks', { model, content: contentWithoutRole });
    }
    const invalidInlineImage =
      /\/api\/plan\/v3\/?$/.test(CONFIG.arkBaseUrl) &&
      created.status >= 400 &&
      /image_url.*not valid|image format is not supported/i.test(arkError({ response: created })) &&
      content.some((item) => item.type === 'image_url');
    if (invalidInlineImage) {
      console.warn('[video] Agent Plan 不接受浏览器内嵌参考图，本次降级为文生视频');
      created = await ark.post('/contents/generations/tasks', {
        model,
        content: content.filter((item) => item.type !== 'image_url'),
      });
    }
    if (created.status >= 400 || !created.data?.id) {
      res.status(502).json({ error: { message: arkError({ response: created }) } });
      return;
    }
    console.log(`[video] 任务已创建 ${created.data.id} model=${model} duration=${duration}s`);
    res.json({ id: created.data.id, status: 'queued' });
  } catch (e: any) {
    res.status(502).json({ error: { message: arkError(e) } });
  }
});

/** 轮询任务（方舟 -> 画布） */
app.get('/v1/videos/:id', async (req, res) => {
  try {
    const t = await ark.get(`/contents/generations/tasks/${req.params.id}`);
    const d = t.data || {};
    if (t.status >= 400) {
      res.status(502).json({ error: { message: arkError({ response: t }) } });
      return;
    }
    const status =
      d.status === 'succeeded'
        ? 'completed'
        : d.status === 'failed' || d.status === 'cancelled'
          ? d.status
          : 'running';
    const payload: any = { id: req.params.id, status };
    const url = d.content?.video_url;
    if (url) payload.content = { video_url: url };
    if (d.error) payload.error = { message: d.error.message || JSON.stringify(d.error) };
    res.json(payload);
  } catch (e: any) {
    res.status(502).json({ error: { message: arkError(e) } });
  }
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'kirinbang-video-gateway', model: CONFIG.defaultModel });
});

app.listen(CONFIG.port, () => {
  console.log(`kirinbang video-gateway : http://127.0.0.1:${CONFIG.port}  ->  ${CONFIG.arkBaseUrl}`);
});
