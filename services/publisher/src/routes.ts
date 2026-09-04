/**
 * publisher 服务 HTTP API —— 供编排层（kirinbang 编排服务）调用。
 */
import { Router, Request, Response, NextFunction } from 'express';
import { loginPlatform, Platform } from './adapters/login';
import { accountStore } from './store';
import { xiaohongshuService } from './vendor/xiaohongshu';
import { shipinhaoService } from './vendor/shipinhao';
import { CONFIG } from './config';
import { randomUUID } from 'crypto';

export const router = Router();

const loginJobs = new Map<string, { id: string; platform: Platform; status: 'waiting' | 'success' | 'failed'; account?: any; error?: string }>();

function startLoginJob(platform: Platform, timeoutSec?: number) {
  const job = { id: randomUUID(), platform, status: 'waiting' as const };
  loginJobs.set(job.id, job);
  void loginPlatform(platform, timeoutSec).then((result) => {
    const account = accountStore.upsertByUid(platform, { uid: result.userInfo.authorId || result.userInfo.nickname, nickname: result.userInfo.nickname, avatar: result.userInfo.avatar, fansCount: result.userInfo.fansCount, cookies: result.cookies });
    loginJobs.set(job.id, { ...job, status: 'success', account: accountStore.sanitize(account) });
  }).catch((error) => loginJobs.set(job.id, { ...job, status: 'failed', error: error instanceof Error ? error.message : String(error) }));
  return job;
}

const wrap =
  (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

function getService(platform: Platform) {
  if (platform === 'xiaohongshu') return xiaohongshuService;
  if (platform === 'shipinhao') return shipinhaoService;
  throw new Error('不支持的平台：' + platform);
}

function requireAccount(req: Request, res: Response) {
  const account = accountStore.get(req.params.id);
  if (!account) {
    res.status(404).json({ success: false, error: '账号不存在' });
    return null;
  }
  return account;
}

// ---------- 基础信息 ----------

router.get(
  '/platforms',
  wrap(async (_req, res) => {
    res.json({
      success: true,
      data: [
        {
          id: 'xiaohongshu',
          name: '小红书',
          capabilities: ['video', 'image', 'dashboard', 'works', 'comment', 'like'],
          needSignServer: true,
          available: Boolean(CONFIG.signServerUrl),
        },
        {
          id: 'shipinhao',
          name: '微信视频号',
          capabilities: ['video', 'dashboard', 'works', 'comment'],
          needSignServer: false,
          available: true,
        },
      ],
      // 不向调用方暴露内部验签服务地址。
      signServerConfigured: Boolean(CONFIG.signServerUrl),
    });
  }),
);

// ---------- 账号托管 ----------

/**
 * 扫码登录（长轮询接口，调用后弹出浏览器窗口等待扫码，登录完成或超时才返回）
 * body: { platform: 'xiaohongshu' | 'shipinhao', timeoutSec?: number }
 */
router.post(
  '/accounts/login',
  wrap(async (req, res) => {
    const { platform, timeoutSec } = req.body || {};
    if (platform !== 'xiaohongshu' && platform !== 'shipinhao') {
      res.status(400).json({ success: false, error: 'platform 必须是 xiaohongshu 或 shipinhao' });
      return;
    }
    console.log(`[login] 开始 ${platform} 扫码登录，等待用户操作...`);
    res.status(202).json({ success: true, data: startLoginJob(platform as Platform, timeoutSec) });
  }),
);

router.get('/accounts/login/:jobId', wrap(async (req, res) => {
  const job = loginJobs.get(req.params.jobId);
  if (!job) { res.status(404).json({ success: false, error: '登录任务不存在或服务已重启' }); return; }
  res.json({ success: true, data: job });
}));

/** 账号列表 */
router.get(
  '/accounts',
  wrap(async (_req, res) => {
    res.json({ success: true, data: accountStore.list().map(accountStore.sanitize) });
  }),
);

/** 账号详情 */
router.get(
  '/accounts/:id',
  wrap(async (req, res) => {
    const account = requireAccount(req, res);
    if (!account) return;
    res.json({ success: true, data: accountStore.sanitize(account) });
  }),
);

/** 校验登录态（并更新状态） */
router.post(
  '/accounts/:id/check',
  wrap(async (req, res) => {
    const account = requireAccount(req, res);
    if (!account) return;
    const service = getService(account.platform);
    const valid = await service.checkLoginStatus(account.cookies);
    accountStore.updateStatus(account.id, valid ? 'usable' : 'expired');
    res.json({ success: true, data: { valid } });
  }),
);

/** 删除账号 */
router.delete(
  '/accounts/:id',
  wrap(async (req, res) => {
    const ok = accountStore.remove(req.params.id);
    res.json({ success: ok });
  }),
);

/** 账号数据看板 query: startDate / endDate (YYYY-MM-DD) */
router.get(
  '/accounts/:id/dashboard',
  wrap(async (req, res) => {
    const account = requireAccount(req, res);
    if (!account) return;
    const service = getService(account.platform);
    const { startDate, endDate } = req.query as { startDate?: string; endDate?: string };
    const result = await service.getDashboardFunc(account.cookies, startDate, endDate);
    res.json({ success: true, data: result.data });
  }),
);

/** 作品列表 */
router.get(
  '/accounts/:id/works',
  wrap(async (req, res) => {
    const account = requireAccount(req, res);
    if (!account) return;
    const page = parseInt((req.query.page as string) || '0', 10);
    if (account.platform === 'xiaohongshu') {
      const cookieString = account.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
      const result = await xiaohongshuService.getWorks(cookieString, page);
      res.json({ success: true, data: result?.data?.data?.notes ?? [] });
      return;
    }
    const result = await shipinhaoService.getPostList(account.cookies, {
      pageNo: page,
      pageSize: 20,
    });
    res.json({ success: true, data: result?.list ?? [] });
  }),
);

// ---------- 发布 ----------

/**
 * 视频发布
 * body: {
 *   accountId: string,
 *   filePath: string,          // 服务器本地视频文件路径
 *   cover: string,             // 封面图路径（xhs 必填）
 *   title?: string, desc?: string,
 *   topics?: string[],         // 话题（xhs 需 topicsDetail，见下）
 *   topicsDetail?: [{topicId, topicName}],  // xhs 精确话题（通过 /xhs/topics 检索）
 *   timingTime?: number,       // 定时发布（毫秒时间戳）
 *   visibility_type?: 0|1|4,   // xhs：0公共 1私密 4好友
 *   postFlag?: 0|1,            // sph：原创声明
 *   proxy?: string
 * }
 */
router.post(
  '/publish/video',
  wrap(async (req, res) => {
    const body = req.body || {};
    const account = accountStore.get(body.accountId);
    if (!account) {
      res.status(404).json({ success: false, error: '账号不存在' });
      return;
    }
    if (account.platform === 'xiaohongshu' && !CONFIG.signServerUrl) {
      res.status(503).json({ success: false, error: '小红书验签服务未配置' });
      return;
    }
    if (!body.filePath) {
      res.status(400).json({ success: false, error: 'filePath 必填' });
      return;
    }
    const logs: string[] = [];
    const callback = (progress: number, msg?: string) => {
      if (msg) logs.push(msg);
      console.log(`[publish:${account.platform}] ${progress}% ${msg || ''}`);
    };

    let result;
    if (account.platform === 'xiaohongshu') {
      result = await xiaohongshuService.publishVideoWorkApi(
        account.cookies,
        body.filePath,
        {
          title: body.title,
          desc: body.desc,
          topicsDetail: body.topicsDetail,
          mentionedUserInfo: body.mentionedUserInfo,
          poiInfo: body.poiInfo,
          cover: body.cover,
          timingTime: body.timingTime,
          visibility_type: body.visibility_type ?? 0,
          proxy: body.proxy || '',
        },
        callback,
      );
    } else {
      if (!body.cover) {
        res.status(400).json({ success: false, error: '视频号发布必须提供封面图 cover' });
        return;
      }
      result = await shipinhaoService.publishVideoWorkApi(
        account.cookies,
        body.filePath,
        {
          cover: body.cover,
          title: body.title,
          topics: body.topics,
          timingTime: body.timingTime,
          mixInfo: body.mixInfo,
          poiInfo: body.poiInfo,
          mentionedUserInfo: body.mentionedUserInfo,
          event: body.event,
          postFlag: body.postFlag ?? 0,
          proxy: body.proxy || '',
        },
        callback,
      );
    }
    res.json({ success: true, data: result, logs });
  }),
);

/**
 * 图文发布（仅小红书）
 * body: { accountId, images: string[], title?, desc?, topicsDetail?, timingTime?, visibility_type?, proxy? }
 */
router.post(
  '/publish/image',
  wrap(async (req, res) => {
    const body = req.body || {};
    const account = accountStore.get(body.accountId);
    if (!account) {
      res.status(404).json({ success: false, error: '账号不存在' });
      return;
    }
    if (account.platform !== 'xiaohongshu') {
      res.status(400).json({ success: false, error: '图文发布目前仅支持小红书' });
      return;
    }
    if (!CONFIG.signServerUrl) {
      res.status(503).json({ success: false, error: '小红书验签服务未配置' });
      return;
    }
    if (!Array.isArray(body.images) || body.images.length === 0) {
      res.status(400).json({ success: false, error: 'images 必填（图片路径数组）' });
      return;
    }
    const result = await xiaohongshuService.publishImageWorkApi(account.cookies, body.images, {
      title: body.title,
      desc: body.desc,
      topicsDetail: body.topicsDetail,
      mentionedUserInfo: body.mentionedUserInfo,
      poiInfo: body.poiInfo,
      timingTime: body.timingTime,
      visibility_type: body.visibility_type ?? 0,
      cover: '',
      proxy: body.proxy || '',
    });
    res.json({ success: true, data: result });
  }),
);

// ---------- 运营辅助 ----------

/** 小红书话题检索（用于发布时带精确话题） */
router.get(
  '/xhs/topics',
  wrap(async (req, res) => {
    const keyword = (req.query.keyword as string) || '';
    const account = accountStore.list().find((a) => a.platform === 'xiaohongshu');
    if (!account) {
      res.status(400).json({ success: false, error: '请先托管小红书账号' });
      return;
    }
    const result = await xiaohongshuService.getTopics({ keyword, cookies: account.cookies });
    res.json({ success: true, data: result?.data?.topics ?? result?.data ?? [] });
  }),
);

/** 视频号合集列表 */
router.get(
  '/sph/mix-list',
  wrap(async (_req, res) => {
    const account = accountStore.list().find((a) => a.platform === 'shipinhao');
    if (!account) {
      res.status(400).json({ success: false, error: '请先托管视频号账号' });
      return;
    }
    const result = await shipinhaoService.getMixList(account.cookies);
    res.json({ success: true, data: result?.data ?? [] });
  }),
);

/** 评论列表 */
router.get(
  '/accounts/:id/comments',
  wrap(async (req, res) => {
    const account = requireAccount(req, res);
    if (!account) return;
    const { noteId, xsecToken, exportId } = req.query as any;
    if (account.platform === 'xiaohongshu') {
      if (!noteId) {
        res.status(400).json({ success: false, error: 'noteId 必填' });
        return;
      }
      const result = await xiaohongshuService.getCommentList(account.cookies, {
        id: noteId,
        xsec_token: xsecToken || '',
      });
      res.json({ success: true, data: result?.data?.comments ?? [] });
      return;
    }
    if (!exportId) {
      res.status(400).json({ success: false, error: 'exportId 必填' });
      return;
    }
    const result = await shipinhaoService.getCommentList(account.cookies, exportId);
    res.json({ success: true, data: result?.commentList ?? result });
  }),
);

/** 发表评论 body: { content, noteId?, xsecToken?, exportId?, targetCommentId? } */
router.post(
  '/accounts/:id/comments',
  wrap(async (req, res) => {
    const account = requireAccount(req, res);
    if (!account) return;
    const body = req.body || {};
    if (account.platform === 'xiaohongshu') {
      const result = await xiaohongshuService.commentPost(
        account.cookies,
        body.noteId,
        body.content,
        body.targetCommentId,
      );
      res.json({ success: true, data: result });
      return;
    }
    const result = await shipinhaoService.createComment(
      account.cookies,
      body.exportId,
      body.content,
      body.targetCommentId ? { commentId: body.targetCommentId } : {},
    );
    res.json({ success: true, data: result });
  }),
);
