/**
 * 微信视频号托管能力 —— 移植自 AiToEarn `electron/plat/shipinhao/index.ts`（MIT）。
 *
 * 移植改动（逻辑保持一致）：
 * - 移除 Electron 依赖：扫码登录迁移至 `adapters/login.ts`（Playwright）
 * - requestNet（Electron net）→ axios 适配层 `adapters/http.ts`
 * - Cookie 类型改为 CookieLike（与 Playwright cookie 结构兼容）
 *
 * 保留能力：视频发布（DFS 分片上传 → 官方转码 → 创建作品，支持定时/话题/合集/@/位置/原创声明）、
 * 账号数据看板、作品列表、评论列表/发布。
 * 视频号接口无需外部验签服务，登录态仅依赖 cookie（sessionid 等）。
 */
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { CommonUtils, CookieLike, CookieToString } from './commonUtils';
import { FileUtils, getFileContent } from './fileUtils';
import { RetryWhile } from './retry';
import requestNet from '../adapters/http';

interface UserInfo {
  authorId: string;
  nickname: string;
  avatar: string;
  fansCount: number;
}

interface UploadArguments {
  apptype: any;
  filetype: any;
  weixinnum: any;
  filekey: string;
  filesize: any;
  taskid: string;
  scene: any;
  [key: string]: any;
}

export type SphPlatformSettingType = {
  cover: string;
  title?: string;
  topics?: string[];
  des?: string;
  /** 定时发布（毫秒时间戳） */
  timingTime?: number;
  // 合集
  mixInfo?: {
    mixId: string;
    mixName: string;
  };
  // 位置信息
  poiInfo?: {
    latitude: number;
    longitude: number;
    poiCity: string;
    poiName: string;
    poiAddress: string;
    poiId: string;
  };
  // @的用户
  mentionedUserInfo?: {
    nickName?: string;
  }[];
  // 活动
  event?: {
    eventCreatorNickname: string;
    eventTopicId: string;
    eventName: string;
  };
  // 0=非原创 1=原创
  postFlag: 0 | 1;
  proxy?: string;
};

export class ShipinhaoService {
  /** 当前账号绑定的代理（由路由层注入，空=直连） */
  public accountProxy = '';
  setProxy(proxy: string) { this.accountProxy = proxy; return this; }
  private getUserInfoUrl =
    'https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/auth/auth_data';
  private getDashboardUrl =
    'https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/statistic/new_post_total_data';
  private getPublishTraceKeyUrl =
    'https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/post/get-finder-post-trace-key';
  private getPublishUploadParamsUrl =
    'https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/helper/helper_upload_params';
  private getApplyUploadDfsUrl = 'https://finderassistancea.video.qq.com/applyuploaddfs';
  private uploadpartdfsUrl = 'https://finderassistancea.video.qq.com/uploadpartdfs';
  private uploadCompleteUrl =
    'https://finderassistancea.video.qq.com/completepartuploaddfs';
  private postClipVideoUrl =
    'https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/post/post_clip_video';
  private postCreateVideoUrl =
    'https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/post/post_create';
  private getUserWorkListUrl =
    'https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/post/post_list';
  private fileBlockSize = 8388608;
  private callback?: (progress: number, msg?: string) => void;

  /** 获取用户信息 */
  async getUserInfo(cookies: CookieLike[]): Promise<UserInfo> {
    const cookieString = CommonUtils.convertCookieToJson(cookies);
    const res = await this.makeRequest(
      this.getUserInfoUrl,
      {
        method: 'POST',
        headers: {
          Origin: 'https://channels.weixin.qq.com',
          Referer: 'https://channels.weixin.qq.com/platform',
          Cookie: cookieString,
        },
        timeout: 15000,
      },
      '',
    );
    if (res.errCode === 0) {
      return {
        authorId: res.data.finderUser.uniqId ?? '',
        nickname: res.data.finderUser.nickname ?? '',
        avatar: res.data.finderUser.headImgUrl ?? '',
        fansCount: res.data.finderUser.fansCount ?? 0,
      };
    } else {
      throw new Error(res.data?.errMsg ?? '未知错误');
    }
  }

  /** 检查用户登录是否过期 */
  async checkLoginStatus(cookies: CookieLike[] | string): Promise<boolean> {
    const cookieString = CommonUtils.convertCookieToJson(cookies);
    try {
      const res = await this.makeRequest(
        this.getUserInfoUrl,
        {
          method: 'POST',
          headers: {
            Origin: 'https://channels.weixin.qq.com',
            Referer: 'https://channels.weixin.qq.com/platform',
            Cookie: cookieString,
          },
          timeout: 15000,
        },
        '',
      );
      return res.errCode === 0;
    } catch (err) {
      console.log('-------- checkLoginStatus error ---', err);
      return false;
    }
  }

  /** 获取账户信息（创作者看板） */
  async getDashboardFunc(
    cookies: CookieLike[],
    startDate?: string,
    endDate?: string,
  ): Promise<{
    success: boolean;
    data: Array<{
      date?: string;
      zhangfen: number;
      bofang: number;
      pinglun: number;
      dianzan: number;
      fenxiang: number;
      zhuye: number;
    }>;
    res: any;
  }> {
    const cookieString = CommonUtils.convertCookieToJson(cookies);

    const endTs = endDate
      ? Math.floor(new Date(endDate).setHours(0, 0, 0, 0) / 1000).toString()
      : Math.floor(
          new Date(new Date().setDate(new Date().getDate() - 1)).setHours(0, 0, 0, 0) / 1000,
        ).toString();

    const startTs = startDate
      ? Math.floor(new Date(startDate).setHours(0, 0, 0, 0) / 1000).toString()
      : Math.floor(
          new Date(new Date().setDate(new Date().getDate() - 2)).setHours(0, 0, 0, 0) / 1000,
        ).toString();

    const res = await this.makeRequest(
      this.getDashboardUrl,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://channels.weixin.qq.com',
          Referer: 'https://channels.weixin.qq.com/platform',
          Cookie: cookieString,
        },
        timeout: 15000,
        data: {
          endTs,
          interval: 3,
          startTs,
          timestamp: new Date().getTime(),
        },
      },
      '',
    );

    if (res.errCode === 0) {
      const dataArray = [];
      if (endDate && startDate) {
        const dates = res.data.totalData.browse;
        const followData = res.data.totalData.follow;
        const browseData = res.data.totalData.browse;
        const commentData = res.data.totalData.comment;
        const likeData = res.data.totalData.like;
        const forwardData = res.data.totalData.forward;
        const snscoverData = res.data.totalData.snscover;

        for (let i = 0; i < dates.length; i++) {
          dataArray.push({
            date: dates[i],
            zhangfen: followData[i] || 0,
            bofang: browseData[i] || 0,
            pinglun: commentData[i] || 0,
            dianzan: likeData[i] || 0,
            fenxiang: forwardData[i] || 0,
            zhuye: snscoverData[i] || 0,
          });
        }
      } else {
        const indexs = res.data.totalData.browse.length - 1;
        dataArray.push({
          zhangfen: res.data.totalData.follow[indexs] || 0,
          bofang: res.data.totalData.browse[indexs] || 0,
          pinglun: res.data.totalData.comment[indexs] || 0,
          dianzan: res.data.totalData.like[indexs] || 0,
          fenxiang: res.data.totalData.forward[indexs] || 0,
          zhuye: res.data.totalData.snscover[indexs] || 0,
        });
      }

      return { success: true, data: dataArray, res };
    } else {
      throw new Error(res.data?.errMsg ?? '未知错误');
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
      isFile: true,
      headers,
      body: fileContent,
      proxy,
    });
    return res.data;
  }

  /** 获取唯一任务uuid */
  private getUniqueTaskId(): string {
    return 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0,
        v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  /** 获取发布TraceKey */
  private async getPublishTraceKey(cookieString: string, proxy: string): Promise<string> {
    const res = await this.makeRequest(
      this.getPublishTraceKeyUrl,
      {
        method: 'POST',
        headers: { Cookie: cookieString },
        data: {
          objectId: '',
          pluginSessionId: null,
          rawKeyBuff: null,
          reqScene: 7,
          scene: 7,
        },
      },
      proxy,
    );
    if (res.errCode === 0) {
      return res.data.traceKey;
    } else {
      throw new Error('获取TraceKey失败,失败原因:' + (res.errMsg ?? '未知'));
    }
  }

  /** 获取发布上传参数 */
  private async getPublishUploadParams(cookieString: string, proxy: string): Promise<any> {
    const res = await this.makeRequest(
      this.getPublishUploadParamsUrl,
      {
        method: 'POST',
        headers: { Cookie: cookieString },
        data: { reqScene: 7, scene: 7 },
      },
      proxy,
    );
    if (res.errCode === 0) {
      return res.data;
    } else {
      throw new Error('获取上传参数失败,失败原因:' + (res.errMsg ?? '未知'));
    }
  }

  /** 上传视频文件（DFS 分片） */
  private async uploadVideoFile(
    filePath: string,
    uploadParams: any,
    filePartInfo: any,
    proxy: string,
  ): Promise<string> {
    const uploadArguments: UploadArguments = {
      apptype: uploadParams.appType,
      filetype: uploadParams.videoFileType,
      weixinnum: uploadParams.uin,
      filekey: filePath.split(path.sep).slice(-1)[0],
      filesize: filePartInfo.fileSize,
      taskid: this.getUniqueTaskId(),
      scene: uploadParams.scene,
    };

    let uploadArgumentsString = '';
    for (const key in uploadArguments) {
      uploadArgumentsString += `${key}=${uploadArguments[key]}&`;
    }

    const uploadIdRes = await this.uploadFile(
      this.getApplyUploadDfsUrl,
      Buffer.from(
        JSON.stringify({
          BlockPartLength: filePartInfo.blockInfo,
          BlockSum: filePartInfo.blockInfo.length,
        }),
      ),
      {
        Authorization: uploadParams.authKey,
        'Content-Type': 'application/json',
        'X-Arguments': uploadArgumentsString,
      },
      proxy,
    );

    if (!uploadIdRes.UploadID) {
      throw new Error('上传视频失败,失败原因:获取上传id失败');
    }

    const uploadId = uploadIdRes.UploadID;
    const uploadPartInfo: any[] = [];

    for (let i = 0; i < filePartInfo.blockInfo.length; i++) {
      let errorMsg = '';
      const isSuccess = await RetryWhile(async () => {
        if (this.callback)
          this.callback(50, `上传视频（${i}/${filePartInfo.blockInfo.length}）`);
        console.log(`开始上传第 ${i + 1}/${filePartInfo.blockInfo.length} 个分片`);
        const chunkStart = i === 0 ? 0 : filePartInfo.blockInfo[i - 1];
        const chunkEnd = filePartInfo.blockInfo[i] - 1;
        const chunkContent = await FileUtils.getFilePartContent(filePath, chunkStart, chunkEnd);

        const uploadUrl = `${this.uploadpartdfsUrl}?UploadID=${uploadId}&PartNumber=${i + 1}&QuickUpload=2`;
        const uploadPartRes = await this.uploadFile(
          uploadUrl,
          chunkContent,
          {
            Authorization: uploadParams.authKey,
            'X-Arguments': uploadArgumentsString,
            'Content-Type': 'application/octet-stream',
          },
          proxy,
        );

        if (!uploadPartRes?.ETag) {
          errorMsg =
            '上传视频失败,失败原因3:' + uploadPartRes?.data?.['X-Errno'] || '未知错误';
          console.error(errorMsg);
        }

        uploadPartInfo.push({
          PartNumber: i + 1,
          ETag: uploadPartRes.ETag,
        });
        console.log(`第 ${i + 1} 个分片上传成功`);
        return true;
      }, 3);
      if (!isSuccess) {
        throw new Error(errorMsg);
      }
    }

    const uploadCompleteRes = await this.uploadFile(
      this.uploadCompleteUrl + `?UploadID=${uploadId}`,
      Buffer.from(
        JSON.stringify({
          TransFlag: '0_0',
          PartInfo: uploadPartInfo,
        }),
      ),
      {
        Authorization: uploadParams.authKey,
        'Content-Type': 'application/json',
        'X-Arguments': uploadArgumentsString,
      },
      proxy,
    );

    if (!uploadCompleteRes.DownloadURL) {
      throw new Error('上传视频失败,失败原因2:合并分片失败');
    }

    return uploadCompleteRes.DownloadURL.replace(
      'http://wxapp.tc.qq.com',
      'https://finder.video.qq.com',
    );
  }

  /** 上传封面文件 */
  private async uploadCoverFile(
    filePath: string,
    uploadParams: any,
    proxy: string,
  ): Promise<string> {
    const fileData = await getFileContent(filePath);

    const uploadArguments: UploadArguments = {
      apptype: uploadParams.appType,
      filetype: uploadParams.pictureFileType,
      weixinnum: uploadParams.uin,
      filekey: 'finder_video_img.jpeg',
      filesize: fileData.length,
      taskid: this.getUniqueTaskId(),
      scene: uploadParams.scene,
    };

    let uploadArgumentsString = '';
    for (const key in uploadArguments) {
      uploadArgumentsString += `${key}=${uploadArguments[key]}&`;
    }

    const uploadIdRes = await this.uploadFile(
      this.getApplyUploadDfsUrl,
      Buffer.from(
        JSON.stringify({
          BlockPartLength: [fileData.length],
          BlockSum: 1,
        }),
      ),
      {
        Authorization: uploadParams.authKey,
        'Content-Type': 'application/json',
        'X-Arguments': uploadArgumentsString,
      },
      proxy,
    );

    if (!uploadIdRes.UploadID) {
      throw new Error('上传封面失败,失败原因:获取上传id失败');
    }

    const uploadId = uploadIdRes.UploadID;

    const uploadPartRes = await this.uploadFile(
      this.uploadpartdfsUrl + `?UploadID=${uploadId}&PartNumber=1&QuickUpload=2`,
      fileData,
      {
        Authorization: uploadParams.authKey,
        'X-Arguments': uploadArgumentsString,
        'Content-Type': 'application/octet-stream',
      },
      proxy,
    );

    if (!uploadPartRes.ETag) {
      throw new Error('上传封面失败,失败原因:' + uploadPartRes?.data?.['X-Errno'] || '未知错误');
    }

    const uploadPartInfo = [
      {
        PartNumber: 1,
        ETag: uploadPartRes.ETag,
      },
    ];

    const uploadCompleteRes = await this.uploadFile(
      this.uploadCompleteUrl + `?UploadID=${uploadId}`,
      Buffer.from(
        JSON.stringify({
          TransFlag: '0_0',
          PartInfo: uploadPartInfo,
        }),
      ),
      {
        Authorization: uploadParams.authKey,
        'Content-Type': 'application/json',
        'X-Arguments': uploadArgumentsString,
      },
      proxy,
    );

    if (!uploadCompleteRes.DownloadURL) {
      throw new Error('上传封面失败,失败原因:合并分片失败');
    }

    return uploadCompleteRes.DownloadURL;
  }

  /** 提交官方剪辑（转码）任务 */
  private async postClipUploadVideo(
    traceKey: string,
    startUploadTime: number,
    endUploadTime: number,
    remoteFileUrl: string,
    fileInfo: any,
    filePartInfo: any,
    cookieString: string,
    proxy: string,
  ): Promise<any> {
    let videoInfos = null;
    for (const info of fileInfo.streams) {
      if (Object.prototype.hasOwnProperty.call(info, 'codec_type') && info.codec_type === 'video') {
        videoInfos = info;
        break;
      }
    }
    if (!videoInfos) {
      throw new Error('提交剪辑失败,失败原因:未找到视频流');
    }
    if (videoInfos.duration < 3) {
      throw new Error('提交剪辑失败,失败原因:视频时长不能小于3秒!');
    }
    const postClipVideoRes = await this.makeRequest(
      this.postClipVideoUrl,
      {
        method: 'POST',
        headers: {
          Cookie: cookieString,
          'Content-Type': 'application/json',
        },
        data: {
          clipOriginVideoInfo: {
            width: videoInfos.width,
            height: videoInfos.height,
            fileSize: fileInfo.format.size ?? 0,
            duration: videoInfos.duration,
          },
          cropDuration: 0,
          width: videoInfos.width,
          height: videoInfos.height,
          pluginSessionId: null,
          rawKeyBuff: null,
          reqScene: 7,
          scene: 7,
          targetWidth: videoInfos.height,
          targetHeight: videoInfos.width,
          timeStart: 0,
          timestamp: Date.now(),
          traceInfo: {
            traceKey: traceKey,
            uploadCdnStart: startUploadTime,
            uploadCdnEnd: endUploadTime,
          },
          type: 4,
          url: remoteFileUrl,
          useAstraThumbCover: 0,
          x: 0,
          y: 0,
        },
        timeout: 15000,
      },
      proxy,
    );
    if (postClipVideoRes.errCode !== 0) {
      throw new Error('提交剪辑失败,失败原因:' + postClipVideoRes.errMsg);
    }
    const { clipKey } = postClipVideoRes.data;
    return {
      clipKey: clipKey,
      url: remoteFileUrl,
      fileSize: filePartInfo.fileSize,
      duration: Math.ceil(videoInfos.duration),
      width: videoInfos.width,
      height: videoInfos.height,
    };
  }

  /** 创建视频 */
  private async postCreateVideo(
    cookieString: string,
    traceKey: string,
    startUploadTime: number,
    endUploadTime: number,
    clipResult: any,
    platformSetting: any,
    proxy: string,
  ): Promise<{
    lastPublishId: string;
    previewVideoLink: string;
  }> {
    // 处理标题、@好友、话题
    let description = platformSetting['title'] ?? '';
    const topics = [];
    const mentionedUser = [];
    if (platformSetting.topics?.length > 0) {
      for (const topic of platformSetting.topics) {
        description += ` #${topic}`;
        topics.push(topic);
      }
    }
    if (platformSetting.mentionedUserInfo?.length > 0) {
      for (const userInfo of platformSetting.mentionedUserInfo) {
        if (userInfo.nickName !== '') {
          description += ` @${userInfo.nickName}`;
          mentionedUser.push({
            nickname: userInfo.nickName,
          });
        }
      }
    }
    // 处理合集
    let topicMix = {};
    if (
      typeof platformSetting.mixInfo === 'object' &&
      platformSetting.mixInfo?.mixId !== undefined
    ) {
      topicMix = {
        collectionId: platformSetting.mixInfo['mixId'],
        collectionName: platformSetting.mixInfo['mixName'],
      };
    }
    // 处理POI
    let poiInfo = {};
    if (
      typeof platformSetting.poiInfo === 'object' &&
      platformSetting.poiInfo?.poiId !== ''
    ) {
      poiInfo = {
        latitude: platformSetting.poiInfo.latitude,
        longitude: platformSetting.poiInfo.longitude,
        city: platformSetting.poiInfo.poiCity,
        poiName: platformSetting.poiInfo.poiName,
        address: platformSetting.poiInfo.poiAddress,
        poiClassifyId: platformSetting.poiInfo.poiId,
      };
    }
    // 整合请求参数
    const requestData: any = {
      objectType: 0,
      longitude: 0,
      latitude: 0,
      feedLongitude: 0,
      feedLatitude: 0,
      originalFlag: 0,
      topics: topics,
      isFullPost: 1,
      handleFlag: 2,
      videoClipTaskId: clipResult['clipKey'],
      traceInfo: {
        traceKey: traceKey,
        uploadCdnStart: startUploadTime,
        uploadCdnEnd: endUploadTime,
      },
      objectDesc: {
        mpTitle: '',
        description: description,
        extReading: {},
        mediaType: 4,
        location: poiInfo,
        topic: topicMix,
        event: platformSetting['event'] || {},
        mentionedUser: mentionedUser,
        media: [
          {
            url: clipResult['url'],
            fileSize: clipResult['fileSize'],
            thumbUrl: platformSetting['cover'],
            fullThumbUrl: platformSetting['cover'],
            mediaType: 4,
            videoPlayLen: clipResult['duration'],
            width: clipResult['width'],
            height: clipResult['height'],
            md5sum: this.getUniqueTaskId(),
            coverUrl: platformSetting['cover'],
            fullCoverUrl: platformSetting['cover'],
            urlCdnTaskId: clipResult['clipKey'],
          },
        ],
        postFlag: platformSetting.postFlag || 0,
        member: {},
      },
      postFlag: platformSetting.postFlag || 0,
      mode: 1,
      clientid: this.getUniqueTaskId(),
      timestamp: Date.now(),
      rawKeyBuff: null,
      pluginSessionId: null,
      scene: 7,
      reqScene: 7,
    };
    // 处理定时时间
    if (platformSetting.timingTime > Date.now()) {
      requestData.effectiveTime = Math.floor(platformSetting.timingTime / 1000);
    }
    // 发起请求
    const createRes = await this.makeRequest(
      this.postCreateVideoUrl,
      {
        method: 'POST',
        headers: {
          Cookie: cookieString,
          'Content-Type': 'application/json',
        },
        data: JSON.stringify(requestData),
        timeout: 15000,
      },
      proxy,
    );
    if (createRes.errCode !== 0) {
      throw new Error('发布失败,失败原因:' + createRes.errMsg);
    }
    if (
      !Object.prototype.hasOwnProperty.call(createRes.data, 'baseResp') ||
      createRes.data.baseResp.errcode !== 0
    ) {
      throw new Error('发布失败,失败原因:' + createRes.data.baseResp.errmsg);
    }
    return await this.getLastPublishId(cookieString);
  }

  /** 获取用户视频列表最后一条发布的视频Id */
  private async getLastPublishId(cookieString: string): Promise<{
    lastPublishId: string;
    previewVideoLink: string;
  }> {
    const workListRes = await this.makeRequest(
      this.getUserWorkListUrl,
      {
        method: 'POST',
        headers: {
          Cookie: cookieString,
          'Content-Type': 'application/json',
        },
        data: {
          pageSize: 20,
          currentPage: 1,
          rawKeyBuff: null,
          pluginSessionId: null,
          scene: 7,
          reqScene: 7,
        },
      },
      '',
    );

    let work;
    if (workListRes.errCode === 0) {
      const workList = workListRes.data.list;
      if (workList.length > 0) {
        work = workList[0];
      }
    }

    // 获取预览的视频链接
    const previewVideoRes = await this.makeRequest(
      'https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/post/get_object_short_link',
      {
        method: 'POST',
        headers: {
          Cookie: cookieString,
          'Content-Type': 'application/json',
        },
        data: {
          exportId: work.exportId,
          nonceId: work.objectNonce,
        },
      },
      '',
    );

    return {
      lastPublishId: work?.desc?.media[0]?.md5sum ?? '',
      previewVideoLink: previewVideoRes,
    };
  }

  /** 视频作品发布 */
  async publishVideoWorkApi(
    cookies: CookieLike[] | string,
    filePath: string,
    platformSetting: SphPlatformSettingType,
    callback: (progress: number, msg?: string) => void,
  ): Promise<{
    publishTime: number;
    publishId: string;
    shareLink: string;
  }> {
    this.callback = callback;
    callback(5, '加载中...');
    const fileInfo = await FileUtils.getFileInfo(filePath);
    callback(10);
    const cookieString = CommonUtils.convertCookieToJson(cookies);
    callback(15);
    const traceKey = await this.getPublishTraceKey(cookieString, platformSetting.proxy || '');
    callback(20);
    const uploadParams = await this.getPublishUploadParams(cookieString, platformSetting.proxy || '');
    callback(26);
    const filePartInfo = await FileUtils.getFilePartInfo(filePath, this.fileBlockSize);
    const startUploadTime = Math.floor(Date.now() / 1000);
    const remoteVideoUrl = await this.uploadVideoFile(
      filePath,
      uploadParams,
      filePartInfo,
      platformSetting.proxy || '',
    );
    callback(30);
    const endUploadTime = Math.floor(Date.now() / 1000);

    callback(40, '正在上传视频...');
    const clipResult = await this.postClipUploadVideo(
      traceKey,
      startUploadTime,
      endUploadTime,
      remoteVideoUrl,
      fileInfo,
      filePartInfo,
      cookieString,
      platformSetting.proxy || '',
    );
    callback(60, '正在上传封面...');
    const coverUrl = await this.uploadCoverFile(
      platformSetting.cover,
      uploadParams,
      platformSetting.proxy || '',
    );
    callback(80, '正在发布视频...');

    const lastParams = {
      ...platformSetting,
      cover: coverUrl,
      title: platformSetting.title,
      topics: platformSetting.topics ? platformSetting.topics : [],
    };
    const lastPublishRes = await this.postCreateVideo(
      cookieString,
      traceKey,
      startUploadTime,
      endUploadTime,
      clipResult,
      lastParams,
      platformSetting.proxy || '',
    );
    callback(100);

    return {
      publishTime: Math.floor(Date.now() / 1000),
      publishId: lastPublishRes.lastPublishId,
      shareLink: lastPublishRes.previewVideoLink,
    };
  }

  /** 获取作品列表 */
  async getPostList(
    cookies: CookieLike[],
    pageInfo: { pageNo: number; pageSize: number },
  ) {
    const res = await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/post/post_list`,
      headers: {
        cookie: CookieToString(cookies),
      },
      method: 'POST',
      body: {
        currentPage: pageInfo.pageNo,
        forMcn: false,
        needAllCommentCount: true,
        onlyUnread: false,
        pageSize: pageInfo.pageSize,
        pluginSessionId: null,
        rawKeyBuff: null,
        reqScene: 7,
        scene: 7,
        timestamp: Date.now() + '',
        userpageType: 13,
        _log_finder_id: '',
        _log_finder_uin: '',
      },
    });
    return res.data.data;
  }

  /** 获取评论列表 */
  async getCommentList(cookies: CookieLike[], exportId: string) {
    const res = await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://channels.weixin.qq.com/micro/interaction/cgi-bin/mmfinderassistant-bin/comment/comment_list`,
      headers: {
        cookie: CookieToString(cookies),
      },
      method: 'POST',
      body: {
        commentSelection: false,
        exportId,
        forMcn: false,
        lastBuff: '',
        pluginSessionId: null,
        rawKeyBuff: null,
        reqScene: 7,
        scene: 7,
        timestamp: Date.now() + '',
        _log_finder_id: '',
        _log_finder_uin: '',
      },
    });
    return res.data.data;
  }

  /** 评论作品和回复评论 */
  async createComment(
    cookies: CookieLike[],
    exportId: string,
    content: string,
    comment: Partial<{ commentId: string; replyCommentId: string }> = {},
  ) {
    const res = await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://channels.weixin.qq.com/micro/interaction/cgi-bin/mmfinderassistant-bin/comment/create_comment`,
      headers: {
        cookie: CookieToString(cookies),
      },
      method: 'POST',
      body: {
        clientId: uuidv4(),
        comment,
        content,
        exportId,
        pluginSessionId: null,
        rawKeyBuff: null,
        replyCommentId: comment?.commentId || '',
        reqScene: 7,
        rootCommentId: comment?.replyCommentId || '',
        scene: 7,
        timestamp: Date.now() + '',
        _log_finder_id: '',
        _log_finder_uin: '',
      },
    });
    return res.data;
  }

  /** 获取@用户列表 */
  async getUsers(cookies: CookieLike[], keyword: string, page: number) {
    const res = await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/helper/helper_search_finder_account`,
      headers: {
        cookie: CookieToString(cookies),
      },
      method: 'POST',
      body: {
        pageSize: 10,
        currentPage: page,
        offset: (page - 1) * 10,
        query: keyword,
      },
    });
    return res.data;
  }

  /** 获取合集列表 */
  async getMixList(cookies: CookieLike[]) {
    const res = await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/collection/get_collection_list`,
      headers: {
        cookie: CookieToString(cookies),
      },
      method: 'POST',
      body: {
        pageNum: 1,
        pageSize: 200,
      },
    });
    return res.data;
  }

  /** 获取活动列表 */
  async getActivityList(cookies: CookieLike[], query: string) {
    const res = await requestNet<any>({
      proxy: this.accountProxy || '',

      url: `https://channels.weixin.qq.com/cgi-bin/mmfinderassistant-bin/post/post_search_event`,
      headers: {
        cookie: CookieToString(cookies),
      },
      method: 'POST',
      body: { query },
    });
    return res.data;
  }
}

export const shipinhaoService = new ShipinhaoService();
