/**
 * publisher 服务 HTTP API —— 供编排层（kirinbang 编排服务）调用。
 */
import { Router, Request, Response, NextFunction } from 'express';
import { loginPlatform, Platform } from './adapters/login';
import { accountStore } from './store';
import { proxyStore } from './proxyStore';
import requestNet from './adapters/http';
import { xiaohongshuService } from './vendor/xiaohongshu';
import { shipinhaoService } from './vendor/shipinhao';
import { douyinService } from './vendor/douyin';
import { CONFIG } from './config';
import { randomUUID } from 'crypto';

export const router = Router();

const loginJobs = new Map<string, { id: string; platform: Platform; status: 'waiting' | 'success' | 'failed'; account?: any; error?: string }>();

function startLoginJob(platform: Platform, timeoutSec?: number, proxyId?: string) {
  const job = { id: randomUUID(), platform, status: 'waiting' as const };
  loginJobs.set(job.id, job);
  const chosenProxy = proxyStore.get(proxyId) || proxyStore.pickLeastUsed(accountStore.list().map((item) => item.proxyId || ''));
  const playwrightProxy = chosenProxy && !proxyStore.isExpired(chosenProxy) ? { server: `http://${chosenProxy.host}:${chosenProxy.port}`, username: chosenProxy.username, password: chosenProxy.password } : undefined;
  if (playwrightProxy) console.log(`[login] ${platform} 走代理 ${chosenProxy!.host}:${chosenProxy!.port}`);
  void loginPlatform(platform, timeoutSec, playwrightProxy).then((result) => {
    const account = accountStore.upsertByUid(platform, { uid: result.userInfo.authorId || result.userInfo.nickname, nickname: result.userInfo.nickname, avatar: result.userInfo.avatar, fansCount: result.userInfo.fansCount, cookies: result.cookies, extra: result.extra, proxyId: chosenProxy && !proxyStore.isExpired(chosenProxy) ? chosenProxy.id : undefined });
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
  if (platform === 'douyin') return douyinService;
  throw new Error('不支持的平台：' + platform);
}

function requireAccount(req: Request, res: Response) {
  const account = accountStore.get(req.params.id);
  if (!account) {
    res.status(404).json({ success: false, error: '账号不存在' });
    return null;
  }
  applyAccountProxy(account);
  return account;
}

/** 账号绑定的代理注入三个平台服务（空=直连） */
function applyAccountProxy(account: { platform?: string; proxyId?: string }) {
  const proxyUrl = proxyStore.urlOf(account.proxyId);
  if (proxyUrl) console.log(`[proxy] ${account.platform || ''} 调用走代理 ${proxyUrl.split('@')[1] || ''}`);
  xiaohongshuService.setProxy(proxyUrl);
  shipinhaoService.setProxy(proxyUrl);
  douyinService.setProxy(proxyUrl);
}

// ---------- 基础信息 ----------

router.get(
  '/platforms',
  wrap(async (_req, res) => {
    // 绑定/登录态检查只依赖 cookie（无需验签），available 始终为 true；
    // 验签仅影响小红书的作品列表/看板/发布等平台 API 调用，通过 signServerConfigured 单独告知。
    res.json({
      success: true,
      data: [
        {
          id: 'xiaohongshu',
          name: '小红书',
          capabilities: ['video', 'image', 'dashboard', 'works', 'comment', 'like'],
          needSignServer: true,
          available: true,
          signServerConfigured: Boolean(CONFIG.signServerUrl),
        },
        {
          id: 'shipinhao',
          name: '微信视频号',
          capabilities: ['video', 'dashboard', 'works', 'comment'],
          needSignServer: false,
          available: true,
        },
        {
          id: 'douyin',
          name: '抖音',
          capabilities: ['dashboard'],
          needSignServer: false,
          available: true,
          note: '作品/评论/发布待移植（上游 AiToEarn 抖音模块含发布链路）',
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
    if (platform !== 'xiaohongshu' && platform !== 'shipinhao' && platform !== 'douyin') {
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

router.get('/account-groups', wrap(async (_req, res) => {
  res.json({ success: true, data: accountStore.groups() });
}));

router.post('/account-groups', wrap(async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 80) { res.status(400).json({ success: false, error: '分组名称必须是 1-80 个字符' }); return; }
  res.status(201).json({ success: true, data: accountStore.createGroup(name) });
}));

router.patch('/account-groups/:id', wrap(async (req, res) => {
  const name = req.body?.name === undefined ? undefined : String(req.body.name).trim();
  if (name !== undefined && (!name || name.length > 80)) { res.status(400).json({ success: false, error: '分组名称必须是 1-80 个字符' }); return; }
  const group = accountStore.updateGroup(req.params.id, { name, rank: typeof req.body?.rank === 'number' ? req.body.rank : undefined });
  if (!group) { res.status(404).json({ success: false, error: '分组不存在' }); return; }
  res.json({ success: true, data: group });
}));

router.delete('/account-groups/:id', wrap(async (req, res) => {
  if (req.params.id === 'default') { res.status(409).json({ success: false, error: '默认分组不可删除' }); return; }
  const ok = accountStore.removeGroup(req.params.id);
  if (!ok) { res.status(404).json({ success: false, error: '分组不存在' }); return; }
  res.json({ success: true });
}));

router.get('/accounts', wrap(async (req, res) => {
  const query = req.query as Record<string, string | undefined>;
  const page = Math.max(1, Number(query.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize || 20)));
  const sort = ['nickname', 'fansCount', 'loginTime', 'lastCheckedAt'].includes(query.sort || '') ? query.sort! : 'loginTime';
  const order = query.order === 'asc' ? 1 : -1;
  const filtered = accountStore.list().filter((account) => (!query.search || `${account.nickname} ${account.uid}`.toLowerCase().includes(query.search.toLowerCase())) && (!query.platform || account.platform === query.platform) && (!query.groupId || account.groupId === query.groupId) && (!query.status || account.status === query.status)).sort((a, b) => { const left = String((a as any)[sort] || ''); const right = String((b as any)[sort] || ''); return left.localeCompare(right) * order; });
  const items = filtered.slice((page - 1) * pageSize, page * pageSize).map(accountStore.sanitize);
  res.json({ success: true, data: { items, page, pageSize, total: filtered.length, hasMore: page * pageSize < filtered.length, groups: accountStore.groups() } });
}));

router.patch('/accounts/:id/group', wrap(async (req, res) => {
  const account = accountStore.move(req.params.id, String(req.body?.groupId || ''));
  if (!account) { res.status(404).json({ success: false, error: '账号或分组不存在' }); return; }
  res.json({ success: true, data: accountStore.sanitize(account) });
}));

router.post('/accounts/bulk-group', wrap(async (req, res) => {
  if (!Array.isArray(req.body?.accountIds) || req.body.accountIds.length > 100) { res.status(400).json({ success: false, error: 'accountIds 必须是最多 100 个账号' }); return; }
  const result = accountStore.moveMany(req.body.accountIds.map(String), String(req.body.groupId || ''));
  res.json({ success: true, data: result });
}));

router.delete('/accounts/bulk', wrap(async (req, res) => {
  if (!Array.isArray(req.body?.accountIds) || req.body.accountIds.length > 100) { res.status(400).json({ success: false, error: 'accountIds 必须是最多 100 个账号' }); return; }
  res.json({ success: true, data: accountStore.removeMany(req.body.accountIds.map(String)) });
}));

router.post('/accounts/bulk-check', wrap(async (req, res) => {
  if (!Array.isArray(req.body?.accountIds) || req.body.accountIds.length > 50) { res.status(400).json({ success: false, error: 'accountIds 必须是最多 50 个账号' }); return; }
  const results: any[] = [];
  const ids = req.body.accountIds.map(String);
  for (let index = 0; index < ids.length; index += 2) {
    const batch = ids.slice(index, index + 2);
    results.push(...await Promise.all(batch.map(async (id) => { const account = accountStore.get(id); if (!account) return { accountId: id, valid: false, error: '账号不存在' }; try { const valid = await getService(account.platform).checkLoginStatus(account.cookies); accountStore.updateStatus(id, valid ? 'usable' : 'expired'); return { accountId: id, valid, status: valid ? 'usable' : 'expired' }; } catch (error) { const message = error instanceof Error ? error.message.slice(0, 120) : '平台请求失败'; accountStore.updateStatus(id, 'expired', message); return { accountId: id, valid: false, status: 'expired', error: message }; } })));
  }
  res.json({ success: true, data: { items: results } });
}));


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
    // 校验通过时顺带刷新账号公开信息（昵称/头像/粉丝数），补全绑定时可能缺失的字段
    if (valid) {
      try {
        const info = await service.getUserInfo(account.cookies);
        if (info && (info.nickname || info.authorId)) {
          accountStore.updateProfile(account.id, {
            nickname: info.nickname || account.nickname,
            avatar: info.avatar || account.avatar,
            fansCount: info.fansCount ?? account.fansCount,
            uid: info.authorId || account.uid,
          });
        }
      } catch (error) {
        console.log('[check] 刷新账号信息失败（不影响登录态判定）:', error instanceof Error ? error.message : error);
      }
    }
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

/** 账号数据看板 query: startDate / endDate (YYYY-MM-DD)；默认返回近7日聚合 + 每日明细 */
router.get(
  '/accounts/:id/dashboard',
  wrap(async (req, res) => {
    const account = requireAccount(req, res);
    if (!account) return;
    const service = getService(account.platform);
    const { startDate, endDate } = req.query as { startDate?: string; endDate?: string };
    const toDay = (date: Date) => {
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    };
    const start = startDate || toDay(new Date(Date.now() - 6 * 86400000));
    const end = endDate || toDay(new Date());
    const result = await service.getDashboardFunc(account.cookies, start, end);
    // SPH 的 date 字段是日索引（如"37"），统一替换为区间内的真实日期
    const daily: any[] = (result?.data ?? []).map((row: any, index: number) => ({
      ...row,
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(row.date)) ? row.date : toDay(new Date(new Date(start).getTime() + index * 86400000)),
    }));
    const num = (value: unknown) => Number(value) || 0;
    const summary = {
      fans: account.fansCount || 0,
      views: daily.reduce((sum, row) => sum + num(row.bofang), 0),
      likes: daily.reduce((sum, row) => sum + num(row.dianzan), 0),
      comments: daily.reduce((sum, row) => sum + num(row.pinglun), 0),
      newFans: daily.reduce((sum, row) => sum + num(row.zhangfen), 0),
      days: daily.length,
      range: `${start} ~ ${end}`,
    };
    res.json({ success: true, data: { summary, daily } });
  }),
);

/** 作品列表（跨平台统一结构：id/title/time/likes/comments/readCount[/xsecToken]） */
router.get(
  '/accounts/:id/works',
  wrap(async (req, res) => {
    const account = requireAccount(req, res);
    if (!account) return;
    const page = parseInt((req.query.page as string) || '0', 10);
    if (account.platform === 'xiaohongshu') {
      const cookieString = account.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
      const a1 = account.cookies.find((c) => c.name === 'a1')?.value || '';
      const result = await xiaohongshuService.getWorks(cookieString, page, a1);
      // v5 接口结构：{code, success, data:{notes:[...]}}；兼容旧双层 data.data
      const notes = result?.data?.notes ?? result?.data?.data?.notes ?? [];
      const data = notes.map((note: any) => ({
        id: note.id,
        title: note.display_title || note.show_title || '小红书笔记',
        time: note.time || undefined,
        likes: note.likes ?? note.interact_info?.liked ?? 0,
        comments: note.comments_count ?? note.commentCount ?? 0,
        readCount: note.view_count,
        xsecToken: note.xsec_token || '',
        type: note.type || 'normal',
        cover: note.cover?.url_default || note.cover?.url || '',
      }));
      res.json({ success: true, data });
      return;
    }
    if (account.platform === 'douyin') {
      res.json({ success: true, data: [] });
      return;
    }
    const result = await shipinhaoService.getPostList(account.cookies, { pageNo: page || 1, pageSize: 20 });
    const list: any[] = result?.list ?? [];
    const data = list.map((work) => {
      const media = work.desc?.media?.[0] || {};
      return {
        id: work.objectId || '',
        title:
          work.desc?.objectDesc?.description ||
          work.desc?.description ||
          (typeof work.desc === 'string' ? work.desc : '') ||
          '视频号作品',
        time: work.createTime ? new Date(work.createTime * 1000).toISOString() : undefined,
        likes: work.likeCount ?? 0,
        comments: work.commentCount ?? 0,
        readCount: work.readCount,
        forwardCount: work.forwardCount ?? 0,
        favCount: work.favCount ?? 0,
        videoUrl: media.url || '',
        cover: media.thumbUrl || media.coverUrl || '',
        duration: media.videoPlayLen,
        width: media.width,
        height: media.height,
      };
    });
    res.json({ success: true, data });
  }),
);

router.get('/accounts/:id/statistics', wrap(async (req, res) => {
  const account = requireAccount(req, res); if (!account) return;
  const result = await getService(account.platform).getDashboardFunc(account.cookies);
  res.json({ success: true, data: result.data });
}));

router.post('/accounts/:id/works/:workId/like', wrap(async (req, res) => {
  const account = requireAccount(req, res); if (!account) return;
  if (account.platform !== 'xiaohongshu') { res.status(409).json({ success: false, error: '当前平台不支持点赞' }); return; }
  res.json({ success: true, data: await xiaohongshuService.likeNote(account.cookies, req.params.workId) });
}));

router.post('/accounts/:id/works/:workId/collect', wrap(async (req, res) => {
  const account = requireAccount(req, res); if (!account) return;
  if (account.platform !== 'xiaohongshu') { res.status(409).json({ success: false, error: '当前平台不支持收藏' }); return; }
  res.json({ success: true, data: await xiaohongshuService.shoucangNote(account.cookies, req.params.workId) });
}));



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
      const xhsList: any[] = result?.data?.comments ?? [];
      const data = xhsList.map((item: any) => ({
        id: String(item.id ?? ''),
        nickname: item.user_info?.nickname || item.user?.nickname || '用户',
        content: item.content || item.text || '',
        likeCount: item.like_count ?? item.likeCount ?? 0,
        time: item.create_time || item.time || undefined,
        subCommentCount: item.sub_comment_count ?? item.subCommentCount ?? 0,
      }));
      res.json({ success: true, data });
      return;
    }
    if (account.platform === 'douyin') {
      res.json({ success: true, data: [] });
      return;
    }
    if (!exportId) {
      res.status(400).json({ success: false, error: 'exportId 必填' });
      return;
    }
    const result = await shipinhaoService.getCommentList(account.cookies, exportId);
    // SPH 返回 {comment:[...], commentCount}；归一化字段供前端统一渲染
    const list: any[] = Array.isArray(result) ? result : result?.comment || result?.commentList || [];
    const data = list.map((item: any) => ({
      id: String(item.commentId ?? item.id ?? ''),
      nickname: item.commentNickname || item.user_info?.nickname || item.user?.nickname || '用户',
      content: item.commentContent || item.content || item.text || '',
      likeCount: item.commentLikeCount ?? item.like_count ?? 0,
      time: item.commentCreatetime ? new Date(Number(item.commentCreatetime) * 1000).toISOString() : item.create_time || undefined,
      subCommentCount: item.levelTwoComment?.length ?? 0,
    }));
    res.json({ success: true, data });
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

/**
 * 多账号互动：用指定账号（actorAccountId）对目标作品（workId）执行 评论/点赞/收藏。
 * 目标作品与执行账号须同平台；workId：小红书=笔记id，视频号=exportId(objectId)。
 */
router.post(
  '/interact',
  wrap(async (req, res) => {
    const body = req.body || {};
    const actor = accountStore.get(body.actorAccountId);
    if (actor) applyAccountProxy(actor);
    if (!actor) {
      res.status(404).json({ success: false, error: '执行账号不存在' });
      return;
    }
    const workId = String(body.workId || '');
    if (!workId) {
      res.status(400).json({ success: false, error: '缺少 workId（笔记id/exportId）' });
      return;
    }
    if (actor.platform === 'xiaohongshu') {
      if (body.action === 'comment') {
        if (!body.content) {
          res.status(400).json({ success: false, error: '评论内容必填' });
          return;
        }
        const result = await xiaohongshuService.commentPost(actor.cookies, workId, body.content, body.targetCommentId);
        res.json({ success: true, data: result });
        return;
      }
      if (body.action === 'like') {
        res.json({ success: true, data: await xiaohongshuService.likeNote(actor.cookies, workId) });
        return;
      }
      if (body.action === 'collect') {
        res.json({ success: true, data: await xiaohongshuService.shoucangNote(actor.cookies, workId) });
        return;
      }
      res.status(400).json({ success: false, error: '不支持的操作（comment/like/collect）' });
      return;
    }
    if (body.action === 'comment') {
      if (!body.content) {
        res.status(400).json({ success: false, error: '评论内容必填' });
        return;
      }
      const result = await shipinhaoService.createComment(
        actor.cookies,
        workId,
        body.content,
        body.targetCommentId ? { commentId: body.targetCommentId } : {},
      );
      const egress = await requestNet({ url: 'http://ip.3322.net', proxy: proxyStore.urlOf(actor.proxyId), timeout: 10000 }).then((x) => String(x.data).trim()).catch(() => '');
      res.json({ success: true, data: result, egressIp: egress });
      return;
    }
    res.status(400).json({ success: false, error: '视频号暂仅支持评论互动' });
  }),
);

/** 代理池：列表（含使用数/过期状态） */
router.get('/proxies', wrap(async (_req, res) => {
  const accounts = accountStore.list();
  const items = proxyStore.list().map((entry) => {
    const usedBy = accounts.filter((a) => a.proxyId === entry.id).map((a) => a.nickname);
    return { ...proxyStore.sanitize(entry), expired: proxyStore.isExpired(entry), usedBy, usedCount: usedBy.length };
  });
  res.json({ success: true, data: items });
}));

/** 代理池：批量导入（每行 ip|port|user|pass|expire） */
router.post('/proxies', wrap(async (req, res) => {
  const text = String((req.body || {}).text || '');
  if (!text.trim()) {
    res.status(400).json({ success: false, error: '请粘贴代理列表（ip|端口|用户|密码|到期）' });
    return;
  }
  const result = proxyStore.importBatch(text);
  res.json({ success: true, data: result });
}));

/** 代理池：移除 */
router.delete('/proxies/:id', wrap(async (req, res) => {
  res.json({ success: proxyStore.remove(req.params.id) });
}));

/** 代理池：连通性测试（经代理查询出口 IP） */
router.post('/proxies/:id/test', wrap(async (req, res) => {
  const entry = proxyStore.get(req.params.id);
  if (!entry) {
    res.status(404).json({ success: false, error: '代理不存在' });
    return;
  }
  const url = proxyStore.urlOf(req.params.id);
  if (!url) {
    res.json({ success: true, data: { ip: '', error: '代理已过期' } });
    return;
  }
  try {
    const result = await requestNet({ url: 'http://ip.3322.net', proxy: url, timeout: 12000 });
    res.json({ success: true, data: { ip: String(result.data).trim().slice(0, 90) } });
  } catch (error) {
    res.json({ success: true, data: { ip: '', error: error instanceof Error ? error.message : '连接失败' } });
  }
}));

/** 账号绑定/解绑代理（proxyId 传空即解绑） */
router.post('/accounts/:id/proxy', wrap(async (req, res) => {
  const account = requireAccount(req, res);
  if (!account) return;
  const { proxyId } = req.body || {};
  if (proxyId && !proxyStore.get(proxyId)) {
    res.status(404).json({ success: false, error: '代理不存在' });
    return;
  }
  accountStore.updateProxy(account.id, proxyId || undefined);
  res.json({ success: true, data: { proxyId: proxyId || null } });
}));

/** 账号当前出口 IP（评论/互动实际使用的 IP；绑定代理=代理出口，否则=服务器直连出口） */
router.get('/accounts/:id/egress-ip', wrap(async (req, res) => {
  const account = requireAccount(req, res);
  if (!account) return;
  const proxyUrl = proxyStore.urlOf(account.proxyId);
  try {
    const result = await requestNet({ url: 'http://ip.3322.net', proxy: proxyUrl, timeout: 12000 });
    const proxy = proxyStore.get(account.proxyId);
    res.json({ success: true, data: { ip: String(result.data).trim(), proxied: Boolean(proxyUrl), proxyHost: proxy ? proxy.host + ':' + proxy.port : null } });
  } catch (error) {
    res.json({ success: true, data: { ip: '', proxied: Boolean(proxyUrl), proxyHost: null, error: error instanceof Error ? error.message : '查询失败' } });
  }
}));
