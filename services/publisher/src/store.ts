/**
 * 账号托管存储：持久化各平台账号的登录态（cookie）与基础信息。
 * v1 采用 JSON 文件存储；接入编排层时可替换为 PostgreSQL 等实现。
 */
import * as fs from 'fs';
import * as path from 'path';
import { CONFIG } from './config';
import { CookieLike } from './vendor/commonUtils';

export type Platform = 'xiaohongshu' | 'shipinhao';

export interface StoredAccount {
  id: string;
  platform: Platform;
  uid: string;
  nickname: string;
  avatar: string;
  fansCount: number;
  cookies: CookieLike[];
  loginTime: string;
  /** usable=可用 expired=登录失效 */
  status: 'usable' | 'expired';
}

const STORE_FILE = () => path.join(CONFIG.dataDir, 'accounts.json');

function loadAll(): StoredAccount[] {
  const file = STORE_FILE();
  if (!fs.existsSync(file)) return [];
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return [];
  }
}

function saveAll(accounts: StoredAccount[]) {
  fs.mkdirSync(CONFIG.dataDir, { recursive: true });
  fs.writeFileSync(STORE_FILE(), JSON.stringify(accounts, null, 2), 'utf-8');
}

export const accountStore = {
  list(): StoredAccount[] {
    return loadAll();
  },

  get(id: string): StoredAccount | undefined {
    return loadAll().find((a) => a.id === id);
  },

  upsertByUid(
    platform: Platform,
    data: {
      uid: string;
      nickname: string;
      avatar?: string;
      fansCount?: number;
      cookies: CookieLike[];
    },
  ): StoredAccount {
    const accounts = loadAll();
    let account = accounts.find((a) => a.platform === platform && a.uid === data.uid);
    if (!account) {
      account = {
        id: `${platform}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
        platform,
        uid: data.uid,
        nickname: data.nickname,
        avatar: data.avatar || '',
        fansCount: data.fansCount || 0,
        cookies: [],
        loginTime: new Date().toISOString(),
        status: 'usable',
      };
      accounts.push(account);
    }
    account.nickname = data.nickname;
    account.avatar = data.avatar || account.avatar;
    account.fansCount = data.fansCount ?? account.fansCount;
    account.cookies = data.cookies;
    account.loginTime = new Date().toISOString();
    account.status = 'usable';
    saveAll(accounts);
    return account;
  },

  updateStatus(id: string, status: 'usable' | 'expired') {
    const accounts = loadAll();
    const account = accounts.find((a) => a.id === id);
    if (account) {
      account.status = status;
      saveAll(accounts);
    }
  },

  updateCookies(id: string, cookies: CookieLike[]) {
    const accounts = loadAll();
    const account = accounts.find((a) => a.id === id);
    if (account) {
      account.cookies = cookies;
      account.loginTime = new Date().toISOString();
      saveAll(accounts);
    }
  },

  remove(id: string): boolean {
    const accounts = loadAll();
    const idx = accounts.findIndex((a) => a.id === id);
    if (idx === -1) return false;
    accounts.splice(idx, 1);
    saveAll(accounts);
    return true;
  },

  /** 对外输出时隐藏敏感 cookie 内容 */
  sanitize(a: StoredAccount) {
    const { cookies, ...rest } = a;
    return { ...rest, cookieCount: cookies?.length || 0 };
  },
};
