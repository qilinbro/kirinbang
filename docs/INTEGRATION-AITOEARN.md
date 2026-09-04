# AiToEarn 多平台托管能力集成说明

> 本文档说明 kirinbang 如何集成 [AiToEarn](https://github.com/yikart/AiToEarn)（MIT 协议）的多平台托管能力，
> 包括：能力来源、架构改造点、运行方式、API 参考、风险与后续计划。

## 一、集成了什么

AiToEarn 的「多平台托管」能力位于其 Electron 端（`reference/AiToEarn/project/aitoearn-electron/electron/plat/`），
本质是**平台 Web API 直调**（而非浏览器自动化点击）：

```
扫码登录（BrowserWindow 展示二维码 → 轮询捕获 cookie）
        ↓ 保存 cookie
发布 = 平台私有 API 调用（获取上传许可 → 分片上传视频/图片 → 创建作品）
数据 = 创作者后台 API（播放/点赞/涨粉）
互动 = 评论列表/发评论/点赞/收藏 API
```

相比 Playwright 逐页自动化，API 直调更快、更稳、可无头运行，是本项目选择它作为
发布引擎主干的原因。`social-auto-upload` 降级为备选方案（见 task.md）。

**已移植的平台模块**（`services/publisher/src/vendor/`）：

| 平台 | 能力 | 外部验签依赖 |
|---|---|---|
| 小红书 `xiaohongshu.ts` | 视频/图文发布（定时、话题、@、位置、可见性）、看板、作品列表、评论、点赞、收藏、话题检索 | ⚠️ 需要（X-s/X-t） |
| 微信视频号 `shipinhao.ts` | 视频发布（定时、话题、合集、@、位置、原创声明）、看板、作品列表、评论 | ✅ 无 |

抖音 / 快手 / B站 模块在 AiToEarn 源码中同样存在（`reference/AiToEarn/project/aitoearn-electron/electron/plat/`），
按同样模式移植即可（见「后续计划」）。

## 二、架构改造（去 Electron 化）

AiToEarn 原版是 Electron 桌面应用，平台模块深度耦合 Electron API。移植时保留全部业务逻辑，
仅替换运行时依赖：

| 原（Electron） | 现（Node.js 服务） | 文件 |
|---|---|---|
| `net.request` + `session.fromPartition`（代理） | axios + https-proxy-agent，行为逐条对齐（isFile 强制 octet-stream、响应自动 JSON parse、代理注入 x-forwarded-for） | `src/adapters/http.ts` |
| `BrowserWindow` 扫码登录 + cookie 轮询 | Playwright 有头浏览器，相同的状态机（小红书：www 站 web_session 变化 → 跳创作者站捕获 access-token；视频号：捕获 sessionid） | `src/adapters/login.ts` |
| `screen` 窗口尺寸 | 固定 1100×800 视口 | 同上 |
| ffprobe（Electron 打包路径） | ffprobe-static | `src/vendor/fileUtils.ts` |
| 硬编码验签服务器 `http://116.62.154.231:7879` | 环境变量 `SIGN_SERVER_URL` 可配置 | `src/config.ts` |
| TypeORM/SQLite（Electron 内嵌） | JSON 文件账号库（后续换 PostgreSQL） | `src/store.ts` |

另修复了原版一处运算符优先级 bug（小红书图文 `mimeType` 判断，见 `xiaohongshu.ts` 内注释）。

## 三、运行

```bash
cd services/publisher
cp .env.example .env        # 按需修改端口/验签服务
npm install
npx playwright install chromium   # 首次需安装浏览器（用于扫码登录）
npm run build && npm start        # 生产；开发用 npm run dev
```

要求：
- Node.js ≥ 20（本机已装 24）
- **扫码登录需要桌面环境**（弹出浏览器窗口展示二维码）；无桌面服务器请配 xvfb 或 Windows 远程桌面
- 发布接口传的是**服务器本地文件路径**（视频/封面），编排层生成成片后落到同机磁盘或网络盘

## 四、HTTP API 参考

Base URL: `http://127.0.0.1:8600`（`PORT` 可改）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 健康检查 |
| GET | `/api/platforms` | 支持的平台与能力矩阵 |
| POST | `/api/accounts/login` | 扫码登录（长轮询，body: `{platform}`，弹出浏览器等待扫码） |
| GET | `/api/accounts` | 托管账号列表（cookie 已脱敏） |
| GET | `/api/accounts/:id` | 账号详情 |
| POST | `/api/accounts/:id/check` | 校验登录态（cookie 是否失效） |
| DELETE | `/api/accounts/:id` | 删除账号 |
| GET | `/api/accounts/:id/dashboard?startDate&endDate` | 创作者数据看板 |
| GET | `/api/accounts/:id/works` | 已发布作品列表 |
| POST | `/api/publish/video` | 视频发布（小红书/视频号） |
| POST | `/api/publish/image` | 图文发布（仅小红书） |
| GET | `/api/xhs/topics?keyword=` | 小红书话题检索（发布带话题用） |
| GET | `/api/sph/mix-list` | 视频号合集列表 |
| GET | `/api/accounts/:id/comments` | 评论列表 |
| POST | `/api/accounts/:id/comments` | 发表/回复评论 |

发布示例：

```bash
# 视频号发视频
curl -X POST http://127.0.0.1:8600/api/publish/video \
  -H 'Content-Type: application/json' \
  -d '{
    "accountId": "shipinhao-xxxx",
    "filePath": "D:/videos/demo.mp4",
    "cover": "D:/videos/cover.jpg",
    "title": "标题文案",
    "topics": ["话题1"],
    "postFlag": 1
  }'

# 小红书发图文
curl -X POST http://127.0.0.1:8600/api/publish/image \
  -H 'Content-Type: application/json' \
  -d '{
    "accountId": "xiaohongshu-xxxx",
    "images": ["D:/imgs/1.jpg", "D:/imgs/2.jpg"],
    "title": "标题", "desc": "正文文案 #话题"
  }'
```

## 五、风险与注意事项

1. **小红书验签服务**：X-s/X-t 计算依赖远程签名服务。默认沿用 AiToEarn 源码中硬编码的
   作者公共服务（`116.62.154.231:7879`），**不可控且可能随时下线**，仅供跑通验证。
   生产必须自建签名服务并通过 `SIGN_SERVER_URL` 指向。视频号无此依赖。
2. **平台风控**：API 直调仍可能触发风控（设备指纹、行为频率）。建议：单账号每日发布限量、
   发布间隔随机化、小号先行压测。平台改版会导致接口失效，需跟踪 AiToEarn 上游更新同步移植。
3. **License**：AiToEarn 为 MIT 协议，移植代码保留在 `src/vendor/`，需保留原版权声明
   （见 `services/publisher/README.md` 的署名部分与源文件头注释）。

## 六、后续计划

- [ ] 移植抖音模块（2610 行，含本地 HMAC 签名，部分接口同样依赖验签服务）
- [ ] 移植快手 / B站 模块（769 / 171 行）
- [ ] 自建小红书验签服务（参考 ReaJason/xhs 的本地 execjs 签名方案）
- [ ] 账号 cookie 定时保活（定时调 checkLoginStatus + 失效告警）
- [ ] 账号存储切换 PostgreSQL（接编排层统一数据库）
- [ ] 无桌面服务器的二维码转发登录模式（截图推送/轮询接口）
- [ ] 发布防风控参数化（随机延时、每日限额）
- [ ] 对齐 AiToEarn 上游更新（plat 目录 diff 同步）

## 版权声明

`services/publisher/src/vendor/` 下文件移植自
[yikart/AiToEarn](https://github.com/yikart/AiToEarn)（MIT License, Copyright (c) AiToEarn contributors），
在其基础上做了去 Electron 适配。遵守 MIT 协议要求，此处声明出处；原协议文本见
`reference/AiToEarn/LICENSE`（该目录已被 .gitignore 排除，clone 参考源码后可查）。
