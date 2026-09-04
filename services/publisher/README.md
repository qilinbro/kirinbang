# @kirinbang/publisher —— 多平台托管发布引擎

小红书 / 微信视频号的账号扫码托管与 API 级自动发布服务，是 kirinbang 平台的发布引擎。

## 快速开始（在仓库根目录执行）

```bash
npm install                          # workspaces 统一安装
npx playwright install chromium      # 扫码登录浏览器
npm run build:publisher              # 构建
npm start:publisher                  # http://127.0.0.1:8600
```

配置：复制 `.env.example` 为 `.env` 按需修改（端口/验签服务/超时）。数据默认落在本服务目录的 `data/`（已 gitignore）。

## 能力

- **账号托管**：扫码登录，cookie 持久化，登录态校验
- **发布**：视频（小红书/视频号）、图文（小红书），支持定时发布、话题、@、位置、可见性、原创声明
- **数据**：创作者看板（播放/点赞/涨粉）、作品列表
- **互动**：评论列表、发评论/回复

详细 API 与架构说明见仓库 `docs/INTEGRATION-AITOEARN.md`。

## 版权

`src/vendor/` 移植自 [AiToEarn](https://github.com/yikart/AiToEarn)（MIT License，
Copyright (c) AiToEarn contributors），已做去 Electron 适配（Playwright 登录 + axios 请求层）。
