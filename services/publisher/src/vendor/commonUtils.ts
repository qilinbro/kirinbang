/**
 * 移植自 AiToEarn `electron/util/common.ts`（MIT），仅保留本项目用到的部分。
 */
import * as xml2js from 'xml2js';

export type CookieLike = {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  expires?: number;
  [key: string]: any;
};

export class CommonUtils {
  /** cookie 字符串或对象数组转请求头字符串 */
  static convertCookieToJson(cookieJson: any): string {
    if (typeof cookieJson === 'string') {
      cookieJson = JSON.parse(cookieJson);
    }
    let cookieStr = '';
    cookieJson.forEach((cookie: any) => {
      cookieStr += `${cookie.name}=${cookie.value}; `;
    });
    return cookieStr;
  }

  /** 睡眠指定时长 */
  static waitFor(time: number): Promise<boolean> {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve(true);
      }, time);
    });
  }

  /** 判断字符串是否是 JSON 字符串 */
  static isJsonString(str: string): boolean {
    if (typeof str === 'string') {
      try {
        const obj = JSON.parse(str);
        return !!(typeof obj === 'object' && obj);
      } catch {
        return false;
      }
    }
    return false;
  }

  /** xml 转 json */
  static xml2json(xml: any): Promise<any> {
    return new Promise((resolve, reject) => {
      const parser = new xml2js.Parser();
      parser.parseString(xml, (err: any, result: any) => {
        if (err) {
          reject(err);
        } else {
          resolve(result);
        }
      });
    });
  }

  /** json 转 xml（分片合并请求体） */
  static json2xml(json: object): Promise<string> {
    return new Promise((resolve, reject) => {
      try {
        const builder = new xml2js.Builder({
          rootName: 'CompleteMultipartUpload',
        });
        const xml = builder.buildObject(json);
        resolve(xml);
      } catch (err) {
        reject(err);
      }
    });
  }
}

export const CookieToString = (cookies: CookieLike[]): string => {
  return cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
};
