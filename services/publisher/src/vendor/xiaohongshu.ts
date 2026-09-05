/**
 * 小红书托管能力 —— 移植自 AiToEarn `electron/plat/xiaohongshu/index.ts`（MIT）。
 *
 * 移植改动（逻辑保持一致）：
 * - 移除 Electron 依赖：BrowserWindow/session 扫码登录迁移至 `adapters/login.ts`（Playwright）
 * - requestNet（Electron net）→ axios 适配层 `adapters/http.ts`
 * - X-s/X-t 验签服务地址改为可配置（CONFIG.signServerUrl）
 * - Cookie 类型改为 CookieLike（与 Playwright cookie 结构兼容）
 *
 * 保留能力：图文/视频发布（含定时、话题、@、位置、可见性）、作品列表、
 * 账号数据看板、搜索、评论列表/发布、点赞、收藏。
 */
import * as crypto from 'crypto';
// @ts-ignore image-size v1 无完整类型声明
import sizeOf from 'image-size';
import { CommonUtils, CookieLike, CookieToString } from './commonUtils';
import { FileUtils, getFileContent } from './fileUtils';
import { RetryWhile } from './retry';
import requestNet from '../adapters/http';
import { xhsSigner } from '../adapters/xhsSigner';
import { CONFIG } from '../config';

export type XHSPlatformSettingType = {
  // 标题
  title?: string;
  // 描述
  desc?: string;
  // 定时发布（毫秒时间戳）
  timingTime?: number;
  // @用户
  mentionedUserInfo?: {
    nickName: string;
    uid: string;
  }[];
  // 话题（topicId/topicName 需通过 getTopics 检索获得）
  topicsDetail?: {
    topicId: string;
    topicName: string;
    topicLink?: string;
  }[];
  // 位置
  poiInfo?: {
    poiType: number;
    poiId: string;
    poiName: string;
    poiAddress: string;
  };
  cover: string;
  // 0 公共 1 私密 4 好友
  visibility_type: 0 | 1 | 4;
  proxy?: string;
};

const esec_token = 'ABrmhLmsdmsu9bCQ80qvGPN2CYSjEqwi5G1l2dirNUjaw%3D';

export class XiaohongshuService {
  /** 当前账号绑定的代理（由路由层注入，空=直连） */
  public accountProxy = '';
  setProxy(proxy: string) { this.accountProxy = proxy; return this; }
  private defaultUserAgent = CONFIG.userAgent;
  private loginUrl = 'https://creator.xiaohongshu.com/';
  private loginUrlHome = 'https://www.xiaohongshu.com/';
  private getUserInfoUrl = 'https://edith.xiaohongshu.com/api/sns/web/v2/user/me';
  private getDashboardUrl =
    'https://creator.xiaohongshu.com/api/galaxy/v2/creator/datacenter/account/base';
  private getFansInfoUrl =
    'https://creator.xiaohongshu.com/api/galaxy/creator/home/personal_info';
  private getUploadPermitUrl =
    'https://creator.xiaohongshu.com/api/media/v1/upload/web/permit';
  private postCreateVideoUrl = 'https://edith.xiaohongshu.com/web_api/sns/v2/note';
  private fileBlockSize = 5242880;
  private callback?: (progress: number, msg?: string) => void;

  /** 获取用户信息（接口已强制验签，需携带 X-s/X-t） */
  async getUserInfo(cookies: CookieLike[]) {
    const cookieString = CookieToString(cookies);
    const cookie_a1 = this.extractCookieA1(cookies);
    if (!cookie_a1) throw new Error('缺少 a1 cookie，无法验签');

    const reverseRes: any = await this.getReverseResult({
      url: '/api/sns/web/v2/user/me',
      a1: cookie_a1,
    });

    const userInfo = await this.makeRequest(
      this.getUserInfoUrl,
      {
        method: 'GET',
        headers: {
          Cookie: cookieString,
          Referer: this.loginUrl,
          Origin: this.loginUrl,
          'X-S': reverseRes['X-s'],
          'X-T': reverseRes['X-t'],
          userAgent: this.defaultUserAgent,
        },
      },
      '',
    );

    const fansInfo = await this.makeRequest(
      this.getFansInfoUrl,
      {
        method: 'GET',
        headers: {
          Cookie: cookieString,
          Referer: this.loginUrl,
        },
      },
      '',
    );

    return {
      authorId: userInfo.data?.user_id || '',
      nickname: userInfo.data?.nickname || '',
      avatar: userInfo.data?.imageb || '',
      fansCount: fansInfo.data?.fans_count || 0,
      diagnosis_status: fansInfo.data?.diagnosis_status,
    };
  }

  /** 检查登录态是否有效 */
  async checkLoginStatus(cookies: CookieLike[]): Promise<boolean> {
    try {
      const info = await this.getUserInfo(cookies);
      return !!info.authorId;
    } catch {
      return false;
    }
  }

  /** 获取账户数据（创作者看板） */
  async getDashboardFunc(cookies: CookieLike[], startDate?: string, endDate?: string) {
    const cookieString = CookieToString(cookies);
    const cookie_a1 = this.extractCookieA1(cookies);

    const reverseRes: any = await this.getReverseResult({
      url: '/api/galaxy/v2/creator/datacenter/account/base',
      a1: cookie_a1,
    });

    const userInfo = await this.makeRequest(
      this.getDashboardUrl,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json;charset=UTF-8',
          Cookie: cookieString,
          Referer: 'https://creator.xiaohongshu.com/statistics/account',
          userAgent: this.defaultUserAgent,
          'X-S': reverseRes['X-s'],
          'X-T': reverseRes['X-t'],
        },
      },
      '',
    );

    if (userInfo.code == 0) {
      if (startDate && endDate) {
        const dataList: any[] = [];
        const startTimestamp = new Date(startDate).getTime();
        const endTimestamp = new Date(endDate).getTime() + 1;

        const rise_fans_list = userInfo.data.thirty.rise_fans_list || [];
        const view_list = userInfo.data.thirty.view_list || [];
        const comment_list = userInfo.data.thirty.comment_list || [];
        const like_list = userInfo.data.thirty.like_list || [];
        const home_view_list = userInfo.data.thirty.home_view_list || [];

        const dateMap: { [key: string]: any } = {};
        [
          { list: rise_fans_list, key: 'zhangfen' },
          { list: view_list, key: 'bofang' },
          { list: comment_list, key: 'pinglun' },
          { list: like_list, key: 'dianzan' },
          { list: rise_fans_list, key: 'fenxiang' },
          { list: home_view_list, key: 'zhuye' },
        ].forEach(({ list, key }) => {
          list.forEach((item: any) => {
            const timestamp = item.date;
            if (timestamp >= startTimestamp && timestamp <= endTimestamp) {
              if (!dateMap[timestamp]) {
                dateMap[timestamp] = {
                  date: new Date(timestamp).toISOString().split('T')[0],
                  zhangfen: 0,
                  bofang: 0,
                  pinglun: 0,
                  dianzan: 0,
                  fenxiang: 0,
                  zhuye: 0,
                };
              }
              dateMap[timestamp][key] = item.count;
            }
          });
        });

        const sortedData = Object.values(dateMap).sort(
          (a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime(),
        );

        return { success: true, data: sortedData };
      } else {
        const data = {
          zhangfen: userInfo.data.seven.rise_fans_list[0].count,
          bofang: userInfo.data.seven.view_list[0].count,
          pinglun: userInfo.data.seven.comment_list[0].count,
          dianzan: userInfo.data.seven.like_list[0].count,
          fenxiang: userInfo.data.seven.rise_fans_list[0].count,
          zhuye: userInfo.data.seven.home_view_list[0].count,
        };
        return { success: true, data: [data] };
      }
    } else {
      return { success: false, data: userInfo };
    }
  }

  /** 通用请求方法 */
  private async makeRequest(url: string, options: any, proxy: string): Promise<any> {
    const res = await requestNet({

      url,
      method: options.method,
      headers: options.headers,
      body: options.data,
      proxy: proxy || this.accountProxy,
      timeout: options.timeout,
    });
    return res.data;
  }

  /** 文本响应专用请求方法（返回原始字符串，用于 XML 应答的分片接口） */
  private async makeTextRequest(url: string, options: any): Promise<any> {
    const res = await requestNet({
      proxy: this.accountProxy || '',

      url,
      method: options.method,
      headers: options.headers,
      body: options.data,
      noParse: true,
      timeout: options.timeout,
    });
    return {
      data: res.data,
      headers: res.headers,
      status: res.status,
    };
  }

  /** 从 cookie 中提取 a1（验签必需） */
  private extractCookieA1(cookies: CookieLike[] | string): string | null {
    const arr: CookieLike[] =
      typeof cookies === 'string' ? JSON.parse(cookies) : cookies;
    for (const cookieItem of arr) {
      if (cookieItem.name === 'a1') {
        return cookieItem.value;
      }
    }
    return null;
  }

  /** 获取上传许可证 */
  async getUploadPermit(cookieString: string, scene: string, proxy: string) {
    const permitRes = await this.makeRequest(
      this.getUploadPermitUrl +
        `?biz_name=spectrum&scene=${scene}&file_count=1&version=1&source=web`,
      {
        method: 'GET',
        headers: {
          Cookie: cookieString,
          Referer: this.loginUrl,
        },
      },
      proxy,
    );

    if (permitRes.code !== 0) {
      throw new Error('获取上传许可证失败,失败原因:' + permitRes.msg);
    }
    return permitRes.data.uploadTempPermits;
  }

  /** 上传文件到远程服务器 */
  private async uploadFile(
    url: string,
    fileContent: Buffer,
    headers: any,
    proxy: string,
  ): Promise<any> {
    const res = await requestNet({

      url,
      method: 'PUT',
      headers,
      isFile: true,
      body: fileContent,
      proxy,
    });
    return res;
  }

  /** 上传封面/图片文件 */
  async uploadCoverFile(
    cookieString: string,
    filePath: string,
    proxy: string,
  ): Promise<{
    coverUploadFileId: string;
    coverDimensions: any;
    remotePreviewUrl: string;
  }> {
    const uploadPermit: any = await this.getUploadPermit(cookieString, 'image', proxy);
    const coverUploadFileId = uploadPermit[0].fileIds[0];
    const uploadAddr = uploadPermit[0].uploadAddr;
    const uploadToken = uploadPermit[0].token;
    const uploadBaseUrl = `https://${uploadAddr}/${coverUploadFileId}`;

    const fileContent = await getFileContent(filePath);
    const coverDimensions = sizeOf(fileContent);

    const uploadRes = await this.uploadFile(
      uploadBaseUrl,
      fileContent,
      {
        Referer: this.loginUrl,
        'X-Cos-Security-Token': uploadToken,
      },
      proxy,
    );

    const resHeaders = uploadRes.headers;
    if (!Object.prototype.hasOwnProperty.call(resHeaders, 'x-ros-preview-url')) {
      throw new Error('上传封面失败,失败原因:未获取到previewUrl');
    }
    return {
      coverUploadFileId,
      remotePreviewUrl: resHeaders['x-ros-preview-url'],
      coverDimensions,
    };
  }

  /** 上传视频文件（支持分片） */
  private async uploadVideoFile(
    cookieString: string,
    filePath: string,
    filePartInfo: any,
    fileInfo: any,
    proxy: string,
  ): Promise<{
    uploadFileId: string;
    remotePreviewUrl: string;
    remoteVideoId: string;
  }> {
    const uploadPermit: any = await this.getUploadPermit(cookieString, 'video', proxy);
    const uploadFileId = uploadPermit[0].fileIds[0];
    const uploadAddr = uploadPermit[0].uploadAddr;
    const uploadToken = uploadPermit[0].token;
    const uploadBaseUrl = `https://${uploadAddr}/${uploadFileId}`;
    let remotePreviewUrl = '';
    let remoteVideoId = '';

    if (filePartInfo.blockInfo?.length === 1) {
      const fileContent = await FileUtils.getFilePartContent(
        filePath,
        0,
        filePartInfo.fileSize - 1,
      );
      const uploadRes = await this.uploadFile(
        uploadBaseUrl,
        fileContent,
        {
          'Content-Type': fileInfo.mimeType,
          Referer: this.loginUrl,
          'X-Cos-Security-Token': uploadToken,
        },
        proxy,
      );
      const resHeaders = uploadRes.headers;
      if (
        !Object.prototype.hasOwnProperty.call(resHeaders, 'x-ros-preview-url') ||
        !Object.prototype.hasOwnProperty.call(resHeaders, 'x-ros-video-id')
      ) {
        throw new Error('上传视频失败,失败原因:未获取到videoId');
      }
      remotePreviewUrl = resHeaders['x-ros-preview-url'];
      remoteVideoId = resHeaders['x-ros-video-id'];
    } else {
      // 分片上传
      const uploadIdRes = await this.makeTextRequest(uploadBaseUrl + '?uploads', {
        method: 'POST',
        headers: {
          'Content-Type': fileInfo.mimeType,
          Referer: this.loginUrl,
          'X-Cos-Security-Token': uploadToken,
        },
      });

      if (CommonUtils.isJsonString(uploadIdRes.data)) {
        const parsedRes = JSON.parse(uploadIdRes.data);
        throw new Error('上传视频失败,失败原因:获取上传id失败:' + parsedRes.msg);
      }

      const parsedXml = (await CommonUtils.xml2json(uploadIdRes.data)) as {
        InitiateMultipartUploadResult: { UploadId: string[] };
      };
      const uploadId = parsedXml.InitiateMultipartUploadResult.UploadId[0] ?? '';
      if (uploadId === '') {
        throw new Error('上传视频失败,失败原因:获取上传id失败');
      }

      const uploadPartInfo: any[] = [];

      for (const i in filePartInfo.blockInfo) {
        if (this.callback)
          this.callback(50, `上传视频（${i}/${filePartInfo.blockInfo.length}）`);
        const isSuccess = await RetryWhile(async () => {
          const chunkStart = i === '0' ? 0 : filePartInfo.blockInfo[parseInt(i) - 1];
          const chunkEnd = filePartInfo.blockInfo[i] - 1;
          const chunkContent = await FileUtils.getFilePartContent(
            filePath,
            chunkStart,
            chunkEnd,
          );

          const uploadPartRes = await this.uploadFile(
            uploadBaseUrl + `?uploadId=${uploadId}&partNumber=${parseInt(i) + 1}`,
            chunkContent,
            {
              Referer: this.loginUrl,
              'X-Cos-Security-Token': uploadToken,
            },
            proxy,
          );

          const headers = uploadPartRes.headers;
          if (!Object.prototype.hasOwnProperty.call(headers, 'etag') || headers['etag'] === '') {
            return false;
          }

          uploadPartInfo.push({
            Part: {
              PartNumber: parseInt(i) + 1,
              ETag: headers['etag'],
            },
          });
          return true;
        }, 3);

        if (!isSuccess) {
          throw new Error('上传视频失败,失败原因:上传分片失败');
        }
      }

      // 合并分片
      const completeXml = await CommonUtils.json2xml(uploadPartInfo);
      const completeRes = await this.makeTextRequest(
        uploadBaseUrl + `?uploadId=${uploadId}`,
        {
          method: 'POST',
          headers: {
            Referer: this.loginUrl,
            'X-Cos-Security-Token': uploadToken,
            'Content-Type': 'application/xml',
          },
          data: completeXml,
        },
      );

      if (CommonUtils.isJsonString(completeRes.data)) {
        const parsedRes = JSON.parse(completeRes.data);
        throw new Error('上传视频失败,失败原因:合并分片失败:' + parsedRes.msg);
      }

      const headers = completeRes.headers;
      if (
        !Object.prototype.hasOwnProperty.call(headers, 'x-ros-preview-url') ||
        !Object.prototype.hasOwnProperty.call(headers, 'x-ros-video-id')
      ) {
        throw new Error('上传视频失败,失败原因:未获取到videoId');
      }

      remotePreviewUrl = headers['x-ros-preview-url'];
      remoteVideoId = headers['x-ros-video-id'];
    }

    return {
      uploadFileId,
      remotePreviewUrl,
      remoteVideoId,
    };
  }

  /** 图文作品发布 */
  async publishImageWorkApi(
    cookies: CookieLike[] | string,
    imagePath: string[],
    platformSetting: XHSPlatformSettingType,
  ): Promise<{
    publishTime: number;
    publishId: string;
    shareLink: string;
  }> {
    const cookieString = CommonUtils.convertCookieToJson(cookies);
    const cookie_a1 = this.extractCookieA1(cookies);

    const uploadImgRet = [];
    for (const imgUrl of imagePath) {
      const imgRet = await this.uploadCoverFile(cookieString, imgUrl, platformSetting.proxy || '');
      uploadImgRet.push(imgRet);
    }

    const { shareLink, publishId } = (await this.postCreateVideo(
      cookieString,
      cookie_a1,
      'image',
      { imageList: uploadImgRet },
      platformSetting,
      platformSetting.proxy || '',
    )) as any;

    return {
      publishTime: Math.floor(Date.now() / 1000),
      publishId,
      shareLink,
    };
  }

  /** 创建作品（视频/图文） */
  async postCreateVideo(
    cookieString: string,
    cookie_a1: string | null,
    publishType: 'video' | 'image',
    uploadResult: any,
    platformSetting: any,
    proxy: string,
  ) {
    let xhs_video_info = null;
    let xhs_image_info = null;

    if (publishType === 'video') {
      let videoInfos = null;
      let audioInfos = null;
      for (const info of uploadResult.fileInfo.streams) {
        if (Object.prototype.hasOwnProperty.call(info, 'codec_type') && info.codec_type === 'video') {
          videoInfos = info;
        }
        if (Object.prototype.hasOwnProperty.call(info, 'codec_type') && info.codec_type === 'audio') {
          audioInfos = info;
        }
      }
      if (!videoInfos || !audioInfos) {
        throw new Error('创建作品失败,失败原因:获取视频、音频元信息失败!');
      }
      xhs_video_info = {
        fileid: uploadResult.uploadFileId,
        file_id: uploadResult.uploadFileId,
        format_width: videoInfos.width,
        format_height: videoInfos.height,
        video_preview_type: videoInfos.height > videoInfos.width ? 'full_vertical_screen' : '',
        composite_metadata: {
          video: {
            bitrate: videoInfos.bit_rate ?? '',
            colour_primaries: videoInfos.color_primaries ?? '',
            duration: Math.floor(videoInfos.duration * 1000) ?? '',
            format: videoInfos.codec_long_name.split('/')[1].trim() ?? '',
            frame_rate: videoInfos.r_frame_rate.split('/')[0] ?? '',
            height: videoInfos.height,
            matrix_coefficients: videoInfos.color_primaries ?? '',
            rotation: 0,
            transfer_characteristics: videoInfos.color_primaries ?? '',
            width: videoInfos.width,
          },
          audio: {
            bitrate: audioInfos.bit_rate,
            channels: audioInfos.channels,
            duration: Math.floor(audioInfos.duration * 1000) ?? '',
            format: audioInfos.codec_name.toUpperCase(),
            sampling_rate: audioInfos.sample_rate,
          },
        },
        timelines: [],
        cover: {
          fileid: uploadResult.uploadCoverId,
          file_id: uploadResult.uploadCoverId,
          height: uploadResult.coverDimensions.height,
          width: uploadResult.coverDimensions.width,
          frame: {
            ts: 0,
            is_user_select: false,
            is_upload: true,
          },
        },
        chapters: [],
        chapter_sync_text: false,
        segments: {
          count: 1,
          need_slice: false,
          items: [
            {
              mute: 0,
              speed: 1,
              start: 0,
              duration: videoInfos.duration,
              transcoded: 0,
              media_source: 1,
              original_metadata: {
                video: {
                  bitrate: videoInfos.bit_rate ?? '',
                  colour_primaries: videoInfos.color_primaries ?? '',
                  duration: Math.floor(videoInfos.duration * 1000) ?? '',
                  format: videoInfos.codec_long_name.split('/')[1].trim() ?? '',
                  frame_rate: videoInfos.r_frame_rate.split('/')[0] ?? '',
                  height: videoInfos.height,
                  matrix_coefficients: videoInfos.color_primaries ?? '',
                  rotation: 0,
                  transfer_characteristics: videoInfos.color_primaries ?? '',
                  width: videoInfos.width,
                },
                audio: {
                  bitrate: audioInfos.bit_rate,
                  channels: audioInfos.channels,
                  duration: Math.floor(audioInfos.duration * 1000) ?? '',
                  format: audioInfos.codec_name.toUpperCase(),
                  sampling_rate: audioInfos.sample_rate,
                },
              },
            },
          ],
        },
        entrance: 'web',
        backup_covers: [],
      };
    } else {
      const images = [];
      for (const imgInfo of uploadResult.imageList) {
        images.push({
          file_id: imgInfo.coverUploadFileId,
          width: imgInfo.coverDimensions.width,
          height: imgInfo.coverDimensions.height,
          metadata: {
            source: -1,
          },
          stickers: {
            version: 2,
            floating: [],
          },
          extra_info_json: JSON.stringify({
            // 修正了原版的运算符优先级问题（'image/' + type === 'jpg' 恒为 false）
            mimeType:
              'image/' + (imgInfo.coverDimensions.type === 'jpg' ? 'jpeg' : imgInfo.coverDimensions.type),
          }),
        });
      }
      xhs_image_info = { images };
    }

    // 处理标题、@好友、话题
    let description = platformSetting['desc'] ?? '';
    const hashTag = [];
    if (platformSetting.topicsDetail?.length > 0) {
      for (const topicInfo of platformSetting.topicsDetail) {
        description += ` #${topicInfo.topicName}[话题]# `;
        hashTag.push({
          id: topicInfo.topicId,
          name: topicInfo.topicName,
          link: topicInfo.topicLink,
          type: 'topic',
        });
      }
    }
    const ats = [];
    if (platformSetting.mentionedUserInfo?.length > 0) {
      for (const userInfo of platformSetting.mentionedUserInfo) {
        if (userInfo.nickName !== '' && userInfo.uid !== '') {
          description += ` @${userInfo.nickName} `;
          ats.push({
            nickname: userInfo.nickName,
            user_id: userInfo.uid,
            name: userInfo.nickName,
          });
        }
      }
    }
    // 处理POI
    let post_loc = {};
    if (
      typeof platformSetting.poiInfo === 'object' &&
      platformSetting.poiInfo?.poiId !== ''
    ) {
      post_loc = {
        poi_id: platformSetting.poiInfo.poiId,
        poi_type: platformSetting.poiInfo.poiType,
        subname: platformSetting.poiInfo.poiAddress,
        name: platformSetting.poiInfo.poiName,
      };
    }
    // 整合请求参数
    const requestData = {
      common: {
        type: publishType === 'video' ? 'video' : 'normal',
        title: platformSetting['title'],
        note_id: '',
        desc: description,
        source: JSON.stringify({
          type: 'web',
          ids: '',
          extraInfo: JSON.stringify({
            subType: '',
            systemId: 'web',
          }),
        }),
        business_binds: JSON.stringify({
          version: 1,
          noteId: 0,
          bizType:
            platformSetting.timingTime > Date.now() ? 13 : 0,
          noteOrderBind: {},
          notePostTiming: {
            postTime:
              platformSetting.timingTime > Date.now()
                ? platformSetting.timingTime.toString()
                : '',
          },
          noteCollectionBind: {
            id: '',
          },
        }),
        ats: ats,
        hash_tag: hashTag,
        post_loc: post_loc,
        privacy_info: {
          op_type: 1,
          type: platformSetting['visibility_type'],
          user_ids: platformSetting['visibility_type'] !== 0 ? [] : undefined,
        },
      },
      image_info: xhs_image_info,
      video_info: xhs_video_info,
    };
    // 逆向获取XsXt
    const encryptUrl = this.postCreateVideoUrl.replace('https://edith.xiaohongshu.com', '');
    const reverseRes: any = await this.getReverseResult({
      url: encryptUrl,
      data: requestData,
      a1: cookie_a1,
    });
    // 发起请求
    const createRes = await this.makeRequest(
      this.postCreateVideoUrl,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json;charset=UTF-8',
          Cookie: cookieString,
          Referer: this.loginUrl,
          Origin: this.loginUrl,
          'X-S': reverseRes['X-s'],
          'X-T': reverseRes['X-t'],
        },
        data: JSON.stringify(requestData),
        timeout: 15000,
      },
      proxy,
    );

    // 处理结果
    if (Object.prototype.hasOwnProperty.call(createRes, 'code') && createRes.code === -1) {
      throw new Error('创建作品失败,失败原因:验签未通过');
    }
    if (Object.prototype.hasOwnProperty.call(createRes, 'success') && !createRes.success) {
      throw new Error('创建作品失败,失败原因:' + createRes.msg || '未知');
    }
    if (Object.prototype.hasOwnProperty.call(createRes, 'result') && createRes.result !== 0) {
      throw new Error('创建作品失败,失败原因:' + createRes.msg || '未知');
    }

        if (this.callback) this.callback(80, '发布完成，正在查询结果...');
        const worksList = await this.getWorks(cookieString, 0, cookie_a1 || '');
    const works = worksList.data.data.notes.find((v: any) => v.id === createRes.data.id);
    return {
      shareLink: `https://www.xiaohongshu.com/explore/${createRes.data.id}?xsec_token=${works!.xsec_token}&xsec_source=${works!.xsec_source}`,
      publishId: createRes.data.id,
    };
  }

  /** 视频作品发布 */
  async publishVideoWorkApi(
    cookies: CookieLike[] | string,
    filePath: string,
    platformSetting: XHSPlatformSettingType,
    callback: (progress: number, msg?: string) => void,
  ): Promise<{
    publishTime: number;
    publishId: string;
    shareLink: string;
  }> {
    this.callback = callback;
    callback(5, '正在加载...');
    const fileInfo = await FileUtils.getFileInfo(filePath);
    callback(10);
    const cookieString = CommonUtils.convertCookieToJson(cookies);
    callback(15);
    const filePartInfo = await FileUtils.getFilePartInfo(filePath, this.fileBlockSize);

    callback(20, '正在上传视频...');
    const { uploadFileId } = await this.uploadVideoFile(
      cookieString,
      filePath,
      filePartInfo,
      fileInfo,
      platformSetting.proxy || '',
    );

    callback(60, '正在上传封面...');
    const { coverDimensions, coverUploadFileId } = await this.uploadCoverFile(
      cookieString,
      platformSetting['cover'],
      platformSetting.proxy || '',
    );
    const cookie_a1 = this.extractCookieA1(cookies);

    const uploadResult = {
      uploadFileId,
      uploadCoverId: coverUploadFileId,
      coverDimensions,
      fileInfo,
    };
    callback(70, '正在发布...');

    const result: any = await this.postCreateVideo(
      cookieString,
      cookie_a1,
      'video',
      uploadResult,
      platformSetting,
      platformSetting.proxy || '',
    );
    return {
      publishTime: Math.floor(Date.now() / 1000),
      publishId: result.publishId,
      shareLink: result.shareLink,
    };
  }

  /** 获取X-Sign请求参数 */
  getRequestXSign(requestUrl: any) {
    const replaceUrl = requestUrl.replace('https://www.xiaohongshu.com', '') + 'WSUDD';
    return 'X' + crypto.createHash('md5').update(replaceUrl).digest('hex');
  }

  /**
   * 获取小红书 X-s|X-t 验签。
   * 优先本地签名（Playwright 页面内执行 window._webmsxyw，稳定可控）；
   * 本地失败时回退 CONFIG.signServerUrl 远程服务（如有配置）。
   */
  async getReverseResult(args: any): Promise<any> {
    const a1: string = args?.a1 || '';
    if (a1) {
      try {
        const local = await xhsSigner.sign(args.url, args.data ?? null, a1);
        return local;
      } catch (error) {
        console.log('[xhs] 本地签名失败，回退远程验签服务:', error instanceof Error ? error.message : error);
      }
    }
    if (!CONFIG.signServerUrl) throw new Error('无可用验签方式（本地签名失败且未配置远程验签服务）');
    return requestNet({
      proxy: this.accountProxy || '',

      url: CONFIG.signServerUrl,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
      },
      body: args,
      timeout: 15000,
    }).then((res) => res.data);
  }

  // 获取话题数据
  async getTopics({ keyword, cookies }: { keyword: string; cookies: CookieLike[] }) {
    return await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://edith.xiaohongshu.com/web_api/sns/v1/search/topic`,
      method: 'POST',
      headers: {
        cookie: CookieToString(cookies),
        Referer: this.loginUrl,
        origin: this.loginUrl,
      },
      body: {
        keyword: keyword,
        page: {
          page_size: 30,
          page: 1,
        },
      },
    }).then((r) => r.data);
  }

  // 获取位置数据
  async getLocations(params: {
    latitude: number;
    longitude: number;
    keyword: string;
    cookies: CookieLike[];
  }) {
    return await requestNet<any>({
      proxy: this.accountProxy || '',

      url: 'https://edith.xiaohongshu.com/web_api/sns/v1/local/poi/creator/search',
      headers: {
        cookie: CookieToString(params.cookies),
        Referer: this.loginUrl,
        origin: this.loginUrl,
      },
      method: 'POST',
      body: {
        ...params,
        page: 1,
        size: 50,
        source: 'WEB',
        type: 3,
      },
    }).then((r) => r.data);
  }

  // 获取@用户列表
  async getUsers(cookies: CookieLike[], keyword: string, page: number) {
    return await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://edith.xiaohongshu.com/web_api/sns/v1/search/user_info`,
      headers: {
        cookie: CookieToString(cookies),
        Referer: this.loginUrl,
        origin: this.loginUrl,
      },
      method: 'POST',
      body: {
        keyword,
        search_id: '',
        page: {
          page_size: 10,
          page,
        },
      },
    }).then((r) => r.data);
  }

  // 获取作品列表（自己已发布）。a1 为当前账号 cookie 中的 a1 值（验签依赖）
  async getWorks(cookie: string, page: number = 0, a1?: string) {
    const url = `/web_api/sns/v5/creator/note/user/posted?tab=0&page=${page}`;
    const reverseRes: any = await this.getReverseResult({ url, a1: a1 || '' });
    return await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://edith.xiaohongshu.com${url}`,
      headers: {
        cookie,
        Referer: this.loginUrl,
        origin: this.loginUrl,
        'X-S': reverseRes['X-s'],
        'X-T': reverseRes['X-t'],
        userAgent: this.defaultUserAgent,
      },
      method: 'GET',
    }).then((r) => r.data);
  }

  // 获取评论列表
  async getCommentList(
    cookies: CookieLike[],
    note: { id: string; xsec_token: string },
    cursor?: number,
  ) {
    const url = `/api/sns/web/v2/comment/page?note_id=${note.id}&cursor=${cursor || ''}&top_comment_id=&image_formats=jpg,webp,avif&xsec_token=${note.xsec_token}`;
    const reverseRes: any = await this.getReverseResult({
      url,
      a1: this.extractCookieA1(cookies) || '',
    });
    return await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://edith.xiaohongshu.com${url}`,
      headers: {
        cookie: CookieToString(cookies),
        Referer: this.loginUrlHome,
        origin: this.loginUrlHome,
        'X-S': reverseRes['X-s'],
        'X-T': reverseRes['X-t'],
        userAgent: this.defaultUserAgent,
      },
      method: 'GET',
    }).then((r) => r.data);
  }

  // 点赞作品
  async likeNote(cookies: CookieLike[], noteId: string) {
    const url = `/api/sns/web/v1/note/like`;
    const body = { note_oid: noteId };
    const reverseRes: any = await this.getReverseResult({
      url,
      a1: this.extractCookieA1(cookies) || '',
      data: body,
    });
    return await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://edith.xiaohongshu.com${url}`,
      headers: {
        cookie: CookieToString(cookies),
        Referer: this.loginUrlHome,
        Origin: this.loginUrlHome,
        'X-S': reverseRes['X-s'],
        'X-T': reverseRes['X-t'],
        userAgent: this.defaultUserAgent,
      },
      method: 'POST',
      body,
    }).then((r) => r.data);
  }

  // 收藏作品
  async shoucangNote(cookies: CookieLike[], noteId: string) {
    const url = `/api/sns/web/v1/note/collect`;
    const body = { note_id: noteId };
    const reverseRes: any = await this.getReverseResult({
      url,
      a1: this.extractCookieA1(cookies) || '',
      data: body,
    });
    return await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://edith.xiaohongshu.com${url}`,
      headers: {
        cookie: CookieToString(cookies),
        Referer: this.loginUrlHome,
        Origin: this.loginUrlHome,
        'X-S': reverseRes['X-s'],
        'X-T': reverseRes['X-t'],
        userAgent: this.defaultUserAgent,
      },
      method: 'POST',
      body,
    }).then((r) => r.data);
  }

  // 评论作品（targetCommentId 用于回复）
  async commentPost(
    cookies: CookieLike[],
    noteId: string,
    content: string,
    targetCommentId?: string,
  ) {
    const url = `/api/sns/web/v1/comment/post`;
    const body = {
      note_id: noteId,
      content,
      target_comment_id: targetCommentId || undefined,
      at_users: [],
    };
    const reverseRes: any = await this.getReverseResult({
      url,
      a1: this.extractCookieA1(cookies) || '',
      data: body,
    });
    return await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://edith.xiaohongshu.com${url}`,
      headers: {
        cookie: CookieToString(cookies),
        Referer: this.loginUrlHome,
        Origin: this.loginUrlHome,
        'X-S': reverseRes['X-s'],
        'X-T': reverseRes['X-t'],
        userAgent: this.defaultUserAgent,
      },
      method: 'POST',
      body,
    }).then((r) => r.data);
  }
}

export const xiaohongshuService = new XiaohongshuService();
