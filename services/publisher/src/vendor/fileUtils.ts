/**
 * FileUtils 移植自 AiToEarn `electron/util/file.ts` + `electron/plat/utils/index.ts`（MIT），
 * 将 fluent-ffmpeg 的 ffprobe 路径改为 ffprobe-static 提供，脱离 Electron 环境运行。
 */
import * as fs from 'fs';
import * as path from 'path';
import * as mimeTypes from 'mime-types';
import axios from 'axios';
// @ts-ignore ffprobe-static 无类型声明文件
import ffprobeStatic from 'ffprobe-static';
import ffmpeg from 'fluent-ffmpeg';

ffmpeg.setFfprobePath(ffprobeStatic.path);

export interface FilePartInfo {
  fileSize: number;
  blockInfo: number[];
}

export interface FileInfo {
  streams: any[];
  format: any;
  mimeType?: string;
}

export class FileUtils {
  /** 获取视频文件信息（ffprobe） */
  static getFileInfo(filePath: string): Promise<FileInfo> {
    return new Promise((resolve, reject) => {
      const absolutePath = path.resolve(filePath);
      if (!fs.existsSync(absolutePath)) {
        reject('获取文件信息失败,失败原因:文件不存在');
        return;
      }
      const fileMimeType = mimeTypes.lookup(absolutePath);
      if (!fileMimeType || !fileMimeType.includes('video')) {
        reject('获取文件信息失败,失败原因:不支持的文件格式:' + fileMimeType);
        return;
      }
      ffmpeg.ffprobe(absolutePath, (err: Error | null, metadata: any) => {
        if (err) {
          reject('获取文件信息失败,失败原因:' + err.message);
          return;
        }
        resolve({
          streams: metadata.streams,
          format: metadata.format,
          mimeType: fileMimeType as string,
        });
      });
    });
  }

  /** 获取文件分片信息 */
  static getFilePartInfo(filePath: string, blockSize: number): Promise<FilePartInfo> {
    return new Promise((resolve, reject) => {
      try {
        const fileInfo = fs.statSync(filePath);
        const fileSize = fileInfo.size;
        const blockInfo: number[] = [];
        for (let i = 1; i <= Math.ceil(fileSize / blockSize); i++) {
          if (i === Math.ceil(fileSize / blockSize)) {
            blockInfo.push(fileSize);
          } else {
            blockInfo.push(blockSize * i);
          }
        }
        resolve({ fileSize, blockInfo });
      } catch (err: any) {
        reject('获取分片信息失败,失败原因:' + err.message);
      }
    });
  }

  /** 获取文件分片内容 */
  static getFilePartContent(filePath: string, start: number, end: number): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        const readStream = fs.createReadStream(filePath, { start, end });
        const chunks: Buffer[] = [];
        readStream.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
        });
        readStream.on('end', () => {
          readStream.close();
          resolve(Buffer.concat(chunks));
        });
        readStream.on('error', (err: any) => {
          reject('获取文件分片内容失败,失败原因:' + err.message);
        });
      } catch (err: any) {
        reject('获取文件分片内容失败,失败原因:' + err.message);
      }
    });
  }
}

/** 获取文件内容（本地路径或 http(s) URL） */
export async function getFileContent(filePath: string): Promise<Buffer> {
  if (filePath.includes('https://') || filePath.includes('http://')) {
    const res = await axios.get(filePath, { responseType: 'arraybuffer' });
    return Buffer.from(res.data);
  }
  const absolutePath = path.resolve(filePath);
  return await fs.promises.readFile(absolutePath);
}
