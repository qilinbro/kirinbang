/**
 * 小红书本地验签器：在真实浏览器上下文中调用页面自带的 window._webmsxyw
 * 生成 X-s / X-t（与 MediaCrawler 同款方案），替代不可控的远程验签服务。
 *
 * 用法：sign(url, data, a1) → { 'X-s': string, 'X-t': string }
 * 按需惰性启动持久化 Chromium（headless），签名前把 a1 写入 cookie。
 */
import { chromium, BrowserContext, Page } from 'playwright';
import { CONFIG } from '../config';

export type XhsSign = { 'X-s': string; 'X-t': string };

export class XhsSigner {
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private starting: Promise<void> | null = null;
  private ua =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

  /** 惰性启动签名浏览器（加载小红书页面以注入 shield.js） */
  private async ensure(): Promise<void> {
    if (this.page && !this.page.isClosed()) return;
    if (!this.starting) {
      this.starting = (async () => {
        const context = await chromium.launchPersistentContext(
          // 签名专用档案，独立于登录档案
          CONFIG.dataDir + '/profiles/xhs-signer',
          { headless: true, viewport: { width: 1280, height: 800 }, userAgent: this.ua },
        );
        const page = context.pages()[0] || (await context.newPage());
        await page.goto('https://www.xiaohongshu.com/explore', { waitUntil: 'domcontentloaded', timeout: 30000 });
        // 等待 shield 签名函数注入（页面脚本加载完成）
        await page.waitForFunction('typeof window._webmsxyw === "function"', null, { timeout: 15000 });
        this.context = context;
        this.page = page;
      })().catch((error) => {
        this.starting = null;
        throw error;
      });
    }
    await this.starting;
    this.starting = null;
  }

  /** 重置（页面崩溃/导航后重建） */
  private async reset(): Promise<void> {
    await this.context?.close().catch(() => {});
    this.context = null;
    this.page = null;
    this.starting = null;
  }

  /**
   * 生成签名。a1 为当前账号 cookie 中的 a1 值（签名依赖它）。
   * data 为请求体对象（GET 传 null/undefined）。
   */
  async sign(url: string, data: unknown | null, a1: string): Promise<XhsSign> {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await this.ensure();
        // 签名函数读取 document.cookie 中的 a1，签名前写入
        await this.context!.addCookies([
          { name: 'a1', value: a1, domain: '.xiaohongshu.com', path: '/' },
        ]);
        // evaluate 的函数体在浏览器执行：globalThis 即 window（Node 侧无需 DOM 类型）
        const result = await this.page!.evaluate(
          (input: { u: string; d: unknown | null }) => (globalThis as any)._webmsxyw(input.u, input.d),
          { u: url, d: data ?? null },
        );
        if (result && result['X-s'] && result['X-t']) return result as XhsSign;
        throw new Error('签名结果为空');
      } catch (error) {
        console.log(`[xhs-signer] 签名失败(第${attempt + 1}次):`, error instanceof Error ? error.message : error);
        await this.reset();
      }
    }
    throw new Error('本地签名失败（已重试）');
  }

  async close(): Promise<void> {
    await this.reset();
  }
}

export const xhsSigner = new XhsSigner();
