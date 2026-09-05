/**
 * 抖音托管能力 —— 移植自 AiToEarn `electron/plat/douyin/index.ts`（MIT）。
 *
 * 本次移植范围（账号管理核心）：用户资料、登录态检查、创作者数据看板、话题检索。
 * 发布链路（上传/创建作品）依赖登录时捕获的 localStorage 安全密钥（已由登录适配层
 * 存入账号 extra 字段），代码位于上游 reference/AiToEarn，按需后续补齐移植。
 * 作品列表/评论：上游抖音模块未提供，暂不支持。
 */
import { CommonUtils, CookieLike, CookieToString } from './commonUtils';
import requestNet from '../adapters/http';

export type DouyinPlatformSettingType = {
  title: string;
  cover: string;
  topics?: string[];
  timingTime?: number;
  mentionedUserInfo?: { nickName: string; uid: string }[];
  poiInfo?: any;
  visibility_type: 0 | 1 | 2;
  hot_sentence?: string;
  proxy?: string;
};

export class DouyinService {
  /** 当前账号绑定的代理（由路由层注入，空=直连） */
  public accountProxy = '';
  setProxy(proxy: string) { this.accountProxy = proxy; return this; }
  private defaultUserAgent =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  private loginUrl = 'https://creator.douyin.com/';
  private getUserInfoUrl = 'https://creator.douyin.com/web/api/media/user/info/';
  private getDashboardUrl = "https://creator.douyin.com/janus/douyin/creator/data/overview/dashboard";

  /** 获取用户信息 */
  async getUserInfo(cookies: CookieLike[]) {
    const cookieString = CommonUtils.convertCookieToJson(cookies);
    const res = await this.makeRequest(
      this.getUserInfoUrl,
      { method: 'GET', headers: { Cookie: cookieString }, timeout: 15000 },
      '',
    );
    if (res.status_code === 0) {
      return {
        uid: res.user.sec_uid,
        authorId: res.user.unique_id !== '' ? res.user.unique_id : res.user.uid,
        nickname: res.user.nickname ?? '',
        avatar: res.user.avatar_thumb?.url_list?.[0] ?? '',
        fansCount: res.user.follower_count ?? 0,
      };
    }
    throw new Error(res.status_msg ?? '未知错误');
  }

  /** 检查登录态是否有效 */
  async checkLoginStatus(cookies: CookieLike[] | string): Promise<boolean> {
    try {
      const cookieString = CommonUtils.convertCookieToJson(cookies as any);
      const res = await this.makeRequest(
        this.getUserInfoUrl,
        { method: 'GET', headers: { Cookie: cookieString }, timeout: 15000 },
        '',
      );
      return res.status_code === 0;
    } catch {
      return false;
    }
  }

  /** 创作者数据看板（30 日区间或单日） */
  async getDashboardFunc(cookies: CookieLike[], startDate?: string, endDate?: string) {
    const cookieString = CommonUtils.convertCookieToJson(cookies);
    const res = await this.makeRequest(
      this.getDashboardUrl,
      {
        method: 'POST',
        headers: { Cookie: cookieString },
        data: { recent_days: startDate && endDate ? 30 : 1 },
        timeout: 15000,
      },
      '',
    );
    if (res.status_code !== 0) throw new Error(res.status_msg ?? '未知错误');

    if (startDate && endDate) {
      const dataMap: { [key: string]: any } = {};
      const startDateStr = startDate.replace(/-/g, '');
      const endDateStr = endDate.replace(/-/g, '');
      for (const metric of res.metrics || []) {
        (metric.trends || []).forEach((trend: any) => {
          const dateStr = trend.date_time;
          if (dateStr >= startDateStr && dateStr <= endDateStr) {
            if (!dataMap[dateStr]) {
              dataMap[dateStr] = {
                date: `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`,
                zhangfen: 0, bofang: 0, pinglun: 0, dianzan: 0, fenxiang: 0, zhuye: 0,
              };
            }
            switch (metric.english_metric_name) {
              case 'net_fans_cnt': dataMap[dateStr].zhangfen = trend.value; break;
              case 'play_cnt': dataMap[dateStr].bofang = trend.value; break;
              case 'comment_cnt': dataMap[dateStr].pinglun = trend.value; break;
              case 'digg_cnt': dataMap[dateStr].dianzan = trend.value; break;
              case 'share_count': dataMap[dateStr].fenxiang = trend.value; break;
              case 'homepage_view_cnt': dataMap[dateStr].zhuye = trend.value; break;
            }
          }
        });
      }
      const dataArray = Object.values(dataMap).sort((a: any, b: any) => b.date.localeCompare(a.date));
      return { success: true, data: dataArray };
    }

    // 单日（今日快照，取各指标 trends 末位或 total）
    const pick = (name: string) => {
      const metric = (res.metrics || []).find((item: any) => item.english_metric_name === name);
      const trend = metric?.trends?.[metric.trends.length - 1];
      return trend?.value ?? metric?.total_value ?? 0;
    };
    return {
      success: true,
      data: [
        {
          date: new Date().toISOString().slice(0, 10),
          zhangfen: pick('net_fans_cnt'),
          bofang: pick('play_cnt'),
          pinglun: pick('comment_cnt'),
          dianzan: pick('digg_cnt'),
          fenxiang: pick('share_count'),
          zhuye: pick('homepage_view_cnt'),
        },
      ],
    };
  }

  /** 话题检索（发布时带话题用） */
  async getTopics(cookies: CookieLike[], keyword: string) {
    const res = await requestNet<any>({

      url: `https://creator.douyin.com/web/api/media/hotsearch/word/?keyword=${encodeURIComponent(keyword)}&need_suggest=0`,
      method: 'GET',
      headers: { Cookie: CookieToString(cookies), Referer: this.loginUrl },
    });
    return res.data?.data ?? [];
  }

  /** 通用请求方法 */
  private async makeRequest(url: string, options: any, proxy: string): Promise<any> {
    const res = await requestNet({

      url,
      method: options.method,
      headers: { ...options.headers, userAgent: this.defaultUserAgent },
      body: options.data,
      proxy,
      timeout: options.timeout,
    });
    return res.data;
  }
}

export const douyinService = new DouyinService();
