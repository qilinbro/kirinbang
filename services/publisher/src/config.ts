import * as path from 'path';
import dotenv from 'dotenv';

dotenv.config();

function envStr(key: string, def: string): string {
  const v = process.env[key];
  return v === undefined || v === '' ? def : v;
}

export const CONFIG = {
  port: parseInt(envStr('PORT', '8600'), 10),
  // 默认锚定服务自身目录，避免从不同 cwd 启动时数据落点漂移
  dataDir: envStr('DATA_DIR', path.join(__dirname, '..', 'data')),
  /**
   * 小红书部分接口（创建笔记、数据看板等）需要 X-s/X-t 验签。
   * AiToEarn 原版依赖作者自建的远程签名服务（硬编码 IP），这里改为可配置。
   * 强烈建议生产环境自建签名服务。
   */
  // 验签服务必须显式配置；未配置时相关小红书能力会返回不可用。
  signServerUrl: process.env.SIGN_SERVER_URL?.trim() || '',
  internalToken: process.env.PUBLISHER_INTERNAL_TOKEN?.trim() || '',
  loginTimeoutSec: parseInt(envStr('LOGIN_TIMEOUT', '180'), 10),
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
};
