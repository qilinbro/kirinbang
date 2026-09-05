/**
 * 扫码登录适配层：用 Playwright 复刻 AiToEarn 各平台 `loginOrView` 的
 * Electron BrowserWindow 扫码授权流程。
 *
 * - 小红书：打开 www.xiaohongshu.com → 监听 web_session cookie 变化 →
 *   跳转 creator.xiaohongshu.com/login → 监听 access-token cookie → 返回双域 cookie
 * - 视频号：打开 channels.weixin.qq.com → 监听 sessionid cookie → 返回 cookie
 *
 * 需要有桌面环境的机器运行（弹出浏览器窗口展示二维码）。
 * 无桌面服务器可配合 xvfb 或远程桌面，后续可扩展「二维码转发」模式。
 */
import * as fs from 'fs';
import * as path from 'path';
import { chromium, BrowserContext } from 'playwright';
import { CONFIG } from '../config';
import { CookieLike } from '../vendor/commonUtils';
import { xiaohongshuService } from '../vendor/xiaohongshu';
import { shipinhaoService } from '../vendor/shipinhao';
import { douyinService } from '../vendor/douyin';

export type Platform = 'xiaohongshu' | 'shipinhao' | 'douyin';

export interface LoginResult {
  platform: Platform;
  cookies: CookieLike[];
  userInfo: any;
  extra?: Record<string, unknown>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function newProfileDir(platform: Platform): string {
  const dir = path.join(
    CONFIG.dataDir,
    'profiles',
    `${platform}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
  );
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function launchLoginBrowser(profileDir: string, proxy?: { server: string; username?: string; password?: string }): Promise<BrowserContext> {
  return await chromium.launchPersistentContext(profileDir, {
    headless: false,
    ...(proxy ? { proxy } : {}),
    viewport: { width: 1100, height: 800 },
    userAgent: CONFIG.userAgent,
    args: ['--disable-blink-features=AutomationControlled'],
  });
}

/**
 * 小红书扫码登录（流程对齐 AiToEarn XiaohongshuService.filterCookie）
 */
export async function loginXiaohongshu(timeoutSec?: number, proxy?: { server: string; username?: string; password?: string }): Promise<LoginResult> {
  const timeout = (timeoutSec ?? CONFIG.loginTimeoutSec) * 1000;
  const profileDir = newProfileDir('xiaohongshu');
  const ctx = await launchLoginBrowser(profileDir, proxy);
  const page = ctx.pages()[0] || (await ctx.newPage());

  try {
    await page.goto('https://www.xiaohongshu.com');

    const deadline = Date.now() + timeout;
    let prevWebSession = '';

    while (Date.now() < deadline) {
      const url = page.url();
      if (url.includes('www.xiaohongshu.com')) {
        const homeCookies = await ctx.cookies(['https://www.xiaohongshu.com']);
        const webSession = homeCookies.find((c) => c.name === 'web_session')?.value || '';
        if (!prevWebSession) {
          prevWebSession = webSession;
        }
        // web_session 出现变化说明用户已在主站完成扫码登录
        if (prevWebSession !== webSession) {
          await page.goto('https://creator.xiaohongshu.com/login?source=official');
        }
      } else if (url.includes('creator.xiaohongshu.com')) {
        const creatorCookies = await ctx.cookies(['https://creator.xiaohongshu.com']);
        const alreadyLogin = creatorCookies.some((c) => c.name.includes('access-token'));
        if (alreadyLogin) {
          const homeCookies = await ctx.cookies(['https://www.xiaohongshu.com']);
          const cookies = [...creatorCookies, ...homeCookies] as CookieLike[];
          const userInfo = await xiaohongshuService.getUserInfo(cookies);
          return { platform: 'xiaohongshu', cookies, userInfo };
        }
      }
      await sleep(1500);
    }
    throw new Error('登录超时：未在规定时间内完成扫码');
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * 视频号扫码登录（流程对齐 AiToEarn ShipinhaoService.filterCookie）
 */
export async function loginShipinhao(timeoutSec?: number, proxy?: { server: string; username?: string; password?: string }): Promise<LoginResult> {
  const timeout = (timeoutSec ?? CONFIG.loginTimeoutSec) * 1000;
  const profileDir = newProfileDir('shipinhao');
  const ctx = await launchLoginBrowser(profileDir, proxy);
  const page = ctx.pages()[0] || (await ctx.newPage());

  try {
    await page.goto('https://channels.weixin.qq.com');

    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      // 页面导航后检查 cookie（对齐原版 did-navigate 监听逻辑，这里用轮询兜底）
      const cookies = (await ctx.cookies()) as CookieLike[];
      const alreadyLogin = cookies.some(
        (item) => item.name.includes('sessionid') && item.value !== '',
      );
      if (alreadyLogin) {
        const userInfo = await shipinhaoService.getUserInfo(cookies);
        return { platform: 'shipinhao', cookies, userInfo };
      }
      await sleep(1500);
    }
    throw new Error('登录超时：未在规定时间内完成扫码');
  } finally {
    await ctx.close().catch(() => {});
  }
}


/**
 * 抖音扫码登录（流程对齐 AiToEarn DouyinService.filterCookie + filterLocalStorage）
 * 登录成功标志：sessionid + x-web-secsdk-uid cookie；同时捕获发布所需的安全密钥 localStorage。
 */
export async function loginDouyin(timeoutSec?: number, proxy?: { server: string; username?: string; password?: string }): Promise<LoginResult> {
  const timeout = (timeoutSec ?? CONFIG.loginTimeoutSec) * 1000;
  const profileDir = newProfileDir('douyin');
  const ctx = await launchLoginBrowser(profileDir, proxy);
  const page = ctx.pages()[0] || (await ctx.newPage());

  try {
    await page.goto('https://creator.douyin.com/');
    const deadline = Date.now() + timeout;
    let cookies: any[] = [];
    while (Date.now() < deadline) {
      cookies = await ctx.cookies();
      const ok = cookies.some((c) => c.name.includes('sessionid')) && cookies.some((c) => c.name.includes('x-web-secsdk-uid'));
      if (ok) break;
      await sleep(2000);
    }
    const hasLogin = cookies.some((c) => c.name.includes('sessionid'));
    if (!hasLogin) throw new Error('登录超时：未在规定时间内完成扫码');

    // 捕获发布所需的安全密钥（最多再等 20s 生成）
    const lsDeadline = Date.now() + 20000;
    let extra: Record<string, unknown> | undefined;
    while (Date.now() < lsDeadline) {
      const ready = await page.evaluate(() =>
        (globalThis as any).localStorage['security-sdk/s_sdk_crypt_sdk'] !== undefined &&
        (globalThis as any).localStorage['security-sdk/s_sdk_sign_data_key/web_protect'] !== undefined,
      ).catch(() => false);
      if (ready) {
        const crypt = await page.evaluate(() => (globalThis as any).localStorage['security-sdk/s_sdk_crypt_sdk']);
        const protect = await page.evaluate(() => (globalThis as any).localStorage['security-sdk/s_sdk_sign_data_key/web_protect']);
        extra = { localStorage: { 'security-sdk/s_sdk_crypt_sdk': crypt, 'security-sdk/s_sdk_sign_data_key/web_protect': protect } };
        break;
      }
      await sleep(1500);
    }
    const userInfo = await douyinService.getUserInfo(cookies as any);
    return { platform: 'douyin', cookies: cookies as CookieLike[], userInfo, extra };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function loginPlatform(
  platform: Platform,
  timeoutSec?: number,
  proxy?: { server: string; username?: string; password?: string },
): Promise<LoginResult> {
  if (platform === 'xiaohongshu') return loginXiaohongshu(timeoutSec, proxy);
  if (platform === 'shipinhao') return loginShipinhao(timeoutSec, proxy);
  if (platform === 'douyin') return loginDouyin(timeoutSec, proxy);
  throw new Error('不支持的平台：' + platform);
}
