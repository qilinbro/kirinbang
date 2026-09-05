/**
 * 代理池：账号 IP 隔离（多账号运营防关联）。
 * 数据格式（代理提供商常见导出格式，批量导入）：
 *   ip|port|username|password|expiresAt(YYYY-MM-DD HH:mm:ss，可空)
 * 存储：data/proxies.json（gitignored，含凭据）。
 */
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { CONFIG } from './config';

export type ProxyEntry = {
  id: string;
  host: string;
  port: number;
  username: string;
  password: string;
  expiresAt?: string;
  label?: string;
  createdAt: string;
};

const FILE = () => path.join(CONFIG.dataDir, 'proxies.json');

function loadAll(): ProxyEntry[] {
  try {
    return JSON.parse(fs.readFileSync(FILE(), 'utf-8'));
  } catch {
    return [];
  }
}

function saveAll(list: ProxyEntry[]) {
  fs.mkdirSync(CONFIG.dataDir, { recursive: true });
  fs.writeFileSync(FILE(), JSON.stringify(list, null, 2), 'utf-8');
}

function parseExpires(raw?: string): string | undefined {
  if (!raw) return undefined;
  const date = new Date(raw.replace(/-/g, '/'));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export const proxyStore = {
  list(): ProxyEntry[] {
    return loadAll();
  },

  get(id?: string): ProxyEntry | undefined {
    if (!id) return undefined;
    return loadAll().find((p) => p.id === id);
  },

  /** 批量导入：每行 ip|port|user|pass|expire（自动去重） */
  importBatch(text: string): { added: number; skipped: number } {
    const list = loadAll();
    let added = 0;
    let skipped = 0;
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const parts = line.split('|').map((s) => s.trim());
      if (parts.length < 4) {
        skipped++;
        continue;
      }
      const [host, portStr, username, password, expires] = parts;
      const port = parseInt(portStr, 10);
      if (!host || !port || !username || !password) {
        skipped++;
        continue;
      }
      if (list.some((p) => p.host === host && p.port === port)) {
        skipped++;
        continue;
      }
      list.push({
        id: crypto.randomUUID(),
        host,
        port,
        username,
        password,
        expiresAt: parseExpires(expires),
        createdAt: new Date().toISOString(),
      });
      added++;
    }
    if (added > 0) saveAll(list);
    return { added, skipped };
  },

  remove(id: string): boolean {
    const list = loadAll();
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    list.splice(idx, 1);
    saveAll(list);
    return true;
  },

  isExpired(entry: ProxyEntry): boolean {
    if (!entry.expiresAt) return false;
    return new Date(entry.expiresAt).getTime() < Date.now();
  },

  /** 可用的代理 URL（http://user:pass@host:port）；过期/不存在返回空串 */
  urlOf(id?: string): string {
    const entry = this.get(id);
    if (!entry || this.isExpired(entry)) return '';
    return `http://${entry.username}:${entry.password}@${entry.host}:${entry.port}`;
  },

  /** 选一个最少被账号使用的可用代理（新账号自动分配用） */
  pickLeastUsed(accountProxyIds: string[]): ProxyEntry | undefined {
    const usable = loadAll().filter((p) => !this.isExpired(p));
    if (usable.length === 0) return undefined;
    const counts = new Map<string, number>();
    accountProxyIds.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
    return usable.sort((a, b) => (counts.get(a.id) || 0) - (counts.get(b.id) || 0))[0];
  },

  /** 输出时隐藏密码 */
  sanitize(entry: ProxyEntry) {
    return { ...entry, password: entry.password ? '******' : '' };
  },
};
