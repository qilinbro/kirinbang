import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { CONFIG } from './config';
import { CookieLike } from './vendor/commonUtils';

export type Platform = 'xiaohongshu' | 'shipinhao' | 'douyin';
export type AccountStatus = 'usable' | 'expired';

export interface AccountGroup {
  id: string;
  name: string;
  rank: number;
  isDefault?: boolean;
}

export interface StoredAccount {
  id: string;
  platform: Platform;
  uid: string;
  nickname: string;
  avatar: string;
  fansCount: number;
  cookies: CookieLike[];
  /** 绑定的代理（代理池 id，IP 隔离） */
  proxyId?: string;
  /** 平台附加登录材料（抖音：发布所需的安全密钥 localStorage） */
  extra?: Record<string, unknown>;
  loginTime: string;
  status: AccountStatus;
  groupId: string;
  lastCheckedAt?: string;
  lastCheckError?: string;
}

type StoreData = { version: 2; groups: AccountGroup[]; accounts: StoredAccount[] };
const STORE_FILE = () => path.join(CONFIG.dataDir, 'accounts.json');
const DEFAULT_GROUP_ID = 'default';
let writeTail: Promise<void> = Promise.resolve();

function defaultGroup(): AccountGroup { return { id: DEFAULT_GROUP_ID, name: '默认分组', rank: 0, isDefault: true }; }

function readData(): StoreData {
  const file = STORE_FILE();
  if (!fs.existsSync(file)) return { version: 2, groups: [defaultGroup()], accounts: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as StoreData | StoredAccount[];
    if (Array.isArray(parsed)) return { version: 2, groups: [defaultGroup()], accounts: parsed.map((account) => ({ ...account, groupId: account.groupId || DEFAULT_GROUP_ID })) };
    const groups = Array.isArray(parsed.groups) && parsed.groups.length ? parsed.groups : [defaultGroup()];
    if (!groups.some((group) => group.id === DEFAULT_GROUP_ID)) groups.unshift(defaultGroup());
    return { version: 2, groups, accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [] };
  } catch (error) {
    throw new Error(`账号存储损坏：${error instanceof Error ? error.message : '无法解析 accounts.json'}`);
  }
}

function persist(data: StoreData): Promise<void> {
  writeTail = writeTail.then(async () => {
    fs.mkdirSync(CONFIG.dataDir, { recursive: true });
    const tempFile = `${STORE_FILE()}.${randomUUID()}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempFile, STORE_FILE());
  });
  return writeTail;
}

function withWrite<T>(mutate: (data: StoreData) => T): T {
  const data = readData();
  const result = mutate(data);
  // Queue writes in order; each mutation is applied to the latest persisted snapshot.
  void persist(data);
  return result;
}

export const accountStore = {
  list(): StoredAccount[] { return readData().accounts; },
  groups(): AccountGroup[] { return readData().groups.sort((a, b) => a.rank - b.rank); },
  get(id: string): StoredAccount | undefined { return readData().accounts.find((a) => a.id === id); },
  getGroup(id: string): AccountGroup | undefined { return readData().groups.find((group) => group.id === id); },
  createGroup(name: string, rank?: number) { return withWrite((data) => { const group = { id: randomUUID(), name, rank: rank ?? data.groups.length, isDefault: false }; data.groups.push(group); return group; }); },
  updateGroup(id: string, patch: { name?: string; rank?: number }) { return withWrite((data) => { const group = data.groups.find((item) => item.id === id); if (!group) return undefined; if (patch.name !== undefined) group.name = patch.name; if (patch.rank !== undefined) group.rank = patch.rank; return group; }); },
  removeGroup(id: string) { return withWrite((data) => { if (id === DEFAULT_GROUP_ID) return false; const index = data.groups.findIndex((group) => group.id === id); if (index < 0) return false; data.groups.splice(index, 1); for (const account of data.accounts) if (account.groupId === id) account.groupId = DEFAULT_GROUP_ID; return true; }); },
  move(id: string, groupId: string) { return withWrite((data) => { if (!data.groups.some((group) => group.id === groupId)) return undefined; const account = data.accounts.find((item) => item.id === id); if (!account) return undefined; account.groupId = groupId; return account; }); },
  moveMany(ids: string[], groupId: string) { return withWrite((data) => { if (!data.groups.some((group) => group.id === groupId)) return { updated: [], missing: ids }; const found = new Set<string>(); for (const account of data.accounts) if (ids.includes(account.id)) { account.groupId = groupId; found.add(account.id); } return { updated: ids.filter((id) => found.has(id)), missing: ids.filter((id) => !found.has(id)) }; }); },
  removeMany(ids: string[]) { return withWrite((data) => { const selected = new Set(ids); const removed = data.accounts.filter((account) => selected.has(account.id)).map((account) => account.id); data.accounts = data.accounts.filter((account) => !selected.has(account.id)); return { removed, missing: ids.filter((id) => !removed.includes(id)) }; }); },
  upsertByUid(platform: Platform, input: { uid: string; nickname: string; avatar?: string; fansCount?: number; cookies: CookieLike[]; extra?: Record<string, unknown>; proxyId?: string }): StoredAccount { return withWrite((data) => { let account = data.accounts.find((item) => item.platform === platform && item.uid === input.uid); if (!account) { account = { id: `${platform}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`, platform, uid: input.uid, nickname: input.nickname, avatar: input.avatar || '', fansCount: input.fansCount || 0, cookies: [], loginTime: new Date().toISOString(), status: 'usable', groupId: DEFAULT_GROUP_ID }; data.accounts.push(account); } account.nickname = input.nickname; account.avatar = input.avatar || account.avatar; account.fansCount = input.fansCount ?? account.fansCount; account.cookies = input.cookies; if (input.extra) account.extra = input.extra; if (input.proxyId) account.proxyId = input.proxyId; account.loginTime = new Date().toISOString(); account.status = 'usable'; account.lastCheckError = undefined; return account; }); },
  updateStatus(id: string, status: AccountStatus, error?: string) { return withWrite((data) => { const account = data.accounts.find((item) => item.id === id); if (!account) return undefined; account.status = status; account.lastCheckedAt = new Date().toISOString(); account.lastCheckError = error; return account; }); },
  updateCookies(id: string, cookies: CookieLike[]) { return withWrite((data) => { const account = data.accounts.find((item) => item.id === id); if (!account) return undefined; account.cookies = cookies; account.loginTime = new Date().toISOString(); account.status = 'usable'; return account; }); },
  /** 绑定/解绑代理 */
  updateProxy(id: string, proxyId?: string) { return withWrite((data) => { const account = data.accounts.find((item) => item.id === id); if (!account) return undefined; account.proxyId = proxyId; return account; }); },
  /** 刷新账号公开信息（昵称/头像/粉丝/UID，用于 check 时补全） */
  updateProfile(id: string, profile: { nickname?: string; avatar?: string; fansCount?: number; uid?: string }) { return withWrite((data) => { const account = data.accounts.find((item) => item.id === id); if (!account) return undefined; if (profile.nickname) account.nickname = profile.nickname; if (profile.avatar) account.avatar = profile.avatar; if (typeof profile.fansCount === 'number') account.fansCount = profile.fansCount; if (profile.uid) account.uid = profile.uid; return account; }); },
  remove(id: string): boolean { return this.removeMany([id]).removed.length > 0; },
  sanitize(account: StoredAccount) { const { cookies, ...rest } = account; return { ...rest, groupId: account.groupId || DEFAULT_GROUP_ID, cookieCount: cookies?.length || 0 }; },
};

export const DEFAULT_ACCOUNT_GROUP_ID = DEFAULT_GROUP_ID;
