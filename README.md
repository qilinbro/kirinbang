# kirinbang（麒麟帮）

AI 内容自动化运营平台：选题 → 文案 → 视频 → 剪辑 → 多平台托管发布（小红书/视频号）→ 数据回收。

## 目录导航

```
kirinbang/                  # monorepo（npm workspaces）
├── task.md                 # ★ 计划 + 进度 + 项目规范（唯一进度源，先看这个）
├── docs/                   # 项目文档（集成方案、技术调研）
│   ├── INTEGRATION-AITOEARN.md    # 发布引擎集成说明 + API 参考
│   └── 技术选型调研与组合方案.md
├── apps/
│   ├── web/                # 正式控制台（Next.js + Prisma/PG + BullMQ）
│   └── console/            # 已下线的历史静态原型（仅供参考）
├── services/
│   └── publisher/          # ★ 多平台托管发布引擎（小红书/视频号，移植自 AiToEarn MIT）
├── packages/               # 内部共享库（@kirinbang/*，暂空）
├── integrations/
│   └── infinite-canvas/    # 灵感画布（submodule，产物挂载于 :8090/canvas/）
├── scripts/                # 运维脚本（暂空）
└── reference/              # 上游参考源码（gitignore，不入库）
    └── AiToEarn/
```

## 快速开始（发布引擎）

```bash
npm install                                   # 根目录统一安装（workspaces）
npx playwright install chromium               # publisher 扫码登录需要
npm run build:publisher && npm start:publisher  # http://127.0.0.1:8600
```

环境要求：Node.js ≥ 20；扫码登录需桌面环境（弹出浏览器展示二维码）。

## 控制台

正式控制台已收敛到 `apps/web`，主要入口：

- 无限画布：`http://localhost:8090/canvas/`
- 账号管理：`http://localhost:3000/accounts`
- 麒麟帮 AI 工作台：控制台侧栏「AI 工具」，`http://localhost:3000/deepseek-harness`（基于 DeepSeek Harness，含内容策划、数字人、发布运营、客户跟进入口）

工作台使用独立品牌插件，保留官方会话、工作区、模型与权限设置。`bash scripts/start-dsh.sh` 启动已锁定版本的品牌工作台，沿用现有用户目录；`scripts/start-harness-branded.mjs` 自动更新本机访问配置，不打印访问令牌。控制台右上角「连接设置」仍可编辑直连地址；环境变量配置优先。本次是 UI 品牌定制，业务入口跳转到平台现有模块，不代表 Agent 已能自动执行发布或 CRM 操作。详见 [工作台品牌集成](integrations/deepseek-harness/branding/README.md)。

页面不再使用静态演示账号、指标或任务数据。publisher 不可用时，账号页会显示明确的离线状态，不以 mock 数据替代。

## 本地部署（已完成，Windows）

| 服务 | 地址 |
|---|---|
| web 管理端 | http://localhost:3000（管理员 `admin@kirinbang.local`） |
| publisher 发布引擎 | http://localhost:8600/health |
| console 原型 | http://localhost:8090/canvas/（无限画布） |

```bash
bash scripts/dev-up.sh      # 一键启动（幂等）
bash scripts/dev-down.sh    # 一键停止
```

基础设施：PostgreSQL 17（Windows 服务）、Redis 便携版（`.tools/redis`）、Playwright Chromium。
详细环境清单见 [scripts/README.md](./scripts/README.md)。

## 规划与规范

见 [task.md](./task.md) —— 含分阶段计划、开源选型、以及全仓库强制遵守的「项目规范」章节。
