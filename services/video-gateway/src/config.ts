import * as path from 'path';
import dotenv from 'dotenv';

// 锚定服务自身目录，避免从不同 cwd 启动时读错 .env
dotenv.config({ path: path.join(__dirname, '..', '.env') });

function envStr(key: string, def: string): string {
  const v = process.env[key];
  return v === undefined || v === '' ? def : v;
}

export const CONFIG = {
  port: parseInt(envStr('PORT', '8610'), 10),
  arkBaseUrl: envStr('ARK_BASE_URL', 'https://ark.cn-beijing.volces.com/api/v3'),
  arkApiKey: envStr('ARK_API_KEY', ''),
  defaultModel: envStr('DEFAULT_MODEL', 'doubao-seedance-2-0-260128'),
  maxSeconds: parseInt(envStr('MAX_SECONDS', '15'), 10),
};
