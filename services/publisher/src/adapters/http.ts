/**
 * requestNet 适配层：用 axios 复刻 AiToEarn `electron/plat/requestNet.ts` 的行为，
 * 替换 Electron `net` 模块，使平台模块可脱离 Electron 运行。
 *
 * 行为对齐要点（与原版一致）：
 * - isFile=true 时强制 Content-Type: application/octet-stream，body 原样发送（Buffer）
 * - 普通请求体：对象自动 JSON.stringify，并默认设置 Content-Type: application/json
 * - 响应：isReqFile=true 返回 Buffer；否则尝试 JSON.parse，失败则返回原始字符串
 *   （noParse=true 时跳过解析，用于分片上传合并等返回 XML 的接口）
 * - 代理：支持 http/https 代理字符串
 */
import axios, { AxiosRequestConfig } from 'axios';
import { HttpsProxyAgent } from 'https-proxy-agent';

export interface IRequestNetResult<T> {
  status: number;
  headers: Record<string, any>;
  data: T;
}

export interface IRequestNetParams {
  headers?: Record<string, any>;
  url?: string;
  body?: any;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** body 为原始文件内容 */
  isFile?: boolean;
  /** 响应为文件内容 */
  isReqFile?: boolean;
  formData?: any;
  proxy?: string;
  timeout?: number;
  /** 不做 JSON 解析，返回原始文本（XML 等） */
  noParse?: boolean;
}

function parseProxy(proxyString: string): string | null {
  const s = proxyString.trim();
  if (!s) return null;
  return s.includes('://') ? s : `http://${s}`;
}

export async function requestNet<T = any>(
  params: IRequestNetParams,
): Promise<IRequestNetResult<T>> {
  const { headers, body, method, url, isFile, isReqFile, formData, proxy, timeout, noParse } =
    params;

  const finalHeaders: Record<string, any> = { ...(headers || {}) };
  let agent: HttpsProxyAgent<any> | undefined;

  if (proxy) {
    const proxyUrl = parseProxy(proxy);
    if (!proxyUrl) throw new Error('代理地址不合法');
    agent = new HttpsProxyAgent(proxyUrl);
    const hostPort = proxyUrl.replace(/^[a-z]+:\/\//, '');
    finalHeaders['x-forwarded-for'] = hostPort;
  }

  if (formData && typeof formData.getHeaders === 'function') {
    Object.assign(finalHeaders, formData.getHeaders());
  }

  let data: any = body;
  if (!formData) {
    if (isFile) {
      finalHeaders['Content-Type'] = 'application/octet-stream';
    } else if (body !== undefined && body !== null && body !== '') {
      finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/json';
      if (typeof body !== 'string') {
        data = JSON.stringify(body);
      }
    }
  }

  const config: AxiosRequestConfig = {
    method: method || 'GET',
    url,
    headers: finalHeaders,
    data,
    httpAgent: agent,
    httpsAgent: agent,
    timeout: timeout ?? 60000,
    responseType: isReqFile ? 'arraybuffer' : 'text',
    transformResponse: [(d: any) => d],
    validateStatus: () => true,
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
  };

  const res = await axios.request(config);

  let parsedData: any = res.data;
  if (!isReqFile && !noParse && typeof parsedData === 'string') {
    try {
      parsedData = JSON.parse(parsedData);
    } catch {
      // 保留原始字符串
    }
  }

  return {
    status: res.status,
    headers: (res.headers || {}) as Record<string, any>,
    data: parsedData,
  };
}

export default requestNet;
