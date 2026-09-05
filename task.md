# 内容获客系统 — 开发计划与项目规范（task.md）

> 项目代号：kirinbang（麒麟帮）
> 文档版本：v3.0（2026-09-05）
> 版本历史：
> - v1.0：全自研方案（16~20 周）
> - v2.0：改为「成熟开源项目组合 + 自建编排层」（10~12 周）
> - v2.1：集成 AiToEarn 多平台托管能力 → `services/publisher` 发布引擎
> - v2.2：项目框架规范化（monorepo 标准布局 + 「项目规范」章节）
> - v2.3：专项 S1「卖房场景 · 画布驱动文案与视频生成」立项（**v3.0 起归档，Canvas 降级**）
> - v3.0：**定位重构为「内容获客系统」**（详见第十二章与 `docs/architecture-v3.md`）：四大系统（内容生产中心 / 数字人工厂 / 发布管理 / 客户线索 CRM），先平台化再 Agent；schema 重设计（Prisma v2）

> **本文档双重身份**：① 项目计划与进度（勾选框即进度表）；② 项目规范（第二章为强制约定，所有新代码/新目录必须遵守）。

---

## 一、项目概述

### 1.1 一句话目标
把现有人工运营 SOP（豆包出提示词 → 即梦数字人视频 → 人工发布 → 私信转化 → Excel 管客户）数字化，形成**内容获客系统** = 内容生产 + 多平台分发 + 私域承接 + 销售线索管理。首批对接**小红书、微信视频号**，预留抖音/B站/快手扩展。

### 1.2 建设策略（v3.0 调整）
- **先平台化**：把 Excel + 人工流程搬进系统（四系统 CRUD），再叠加 Agent 自动化（半自动 → 全自动）
- **引擎层**：成熟开源项目 / 移植上游代码（发布已就绪；视频走即梦 Seedance 网关）
- **编排层**：自建轻量胶水层（apps/web + BullMQ worker）
- **Canvas 降级**：无限画布仅作为创作辅助工具 tab，不再投入；未来方向是 Workflow 可视化只读视图

---

## 二、项目规范 ⚠️ 强制约定

### 2.1 目录结构规范（标准布局）

```
kirinbang/                        # monorepo 根（npm workspaces）
├── README.md                     # 项目总览与导航（唯一入口）
├── task.md                       # 本文件：计划 + 进度 + 规范（唯一进度源）
├── package.json                  # workspaces 根：services/* apps/* packages/*
├── .gitignore                    # node_modules/dist/data/.env/reference 一律不入库
├── .editorconfig                 # utf-8 / lf / 2空格
│
├── docs/                         # 项目文档（调研、集成方案、架构决策）
│   ├── INTEGRATION-AITOEARN.md   #   发布引擎集成说明（API 参考）
│   └── 技术选型调研与组合方案.md
│
├── apps/                         # 面向人的应用（有界面、可独立运行）
│   ├── web/                      #   正式管理端（Next.js 15 + Prisma/PG + BullMQ + JWT，开发中）
│   └── console/                  #   运营控制台（静态 UI 原型，定交互与视觉方向）
│
├── services/                     # 可独立部署的后端服务（无界面、暴露 HTTP API）
│   └── publisher/                #   多平台托管发布引擎（小红书/视频号）
│       ├── src/
│       │   ├── adapters/         #     适配层（Playwright 登录、axios 请求）
│       │   ├── vendor/           #     上游移植代码（保留出处与 License）
│       │   ├── config.ts         #     服务配置（环境变量集中读取）
│       │   ├── routes.ts         #     HTTP API 定义
│       │   ├── store.ts          #     持久化（JSON 起步，可换 PG）
│       │   └── index.ts          #     服务入口（唯一 listen）
│       ├── .env.example          #     配置模板（真实 .env 不入库）
│       └── README.md             #     服务说明（快速开始 + 能力清单）
│
├── packages/                     # 内部共享库（@kirinbang/*，当前空占位）
│
├── integrations/                 # 外部项目集成（git submodule，独立运行时）
│   └── infinite-canvas/          #   灵感画布（React+Vite，端口 3001）
│
├── scripts/                      # 运维/一次性脚本（当前空占位）
│
└── reference/                    # 上游参考源码（gitignore，只读不入库）
    └── AiToEarn/                 #   发布能力移植来源
```

**放置规则**（新文件按此判定归属）：

| 要放的东西 | 去处 |
|---|---|
| 暴露 HTTP API 的后端能力 | `services/<name>/` |
| 有界面的应用 / UI 原型 | `apps/<name>/` |
| 跨服务复用的类型/工具 | `packages/<name>/` |
| 集成外部开源项目（submodule） | `integrations/<name>/` |
| 只读的参考源码、调研材料 | `reference/`（源码）或 `docs/`（文档） |
| 一次性/运维脚本 | `scripts/` |
| ⛔ 根目录散落文件 | **禁止**。根目录只允许：README、task.md、工作区配置、规范目录 |

### 2.2 模块边界规范

- **控制台与集成工具分离**：正式控制台为 `apps/web`（Next.js + React），`apps/console` 已下线，仅作历史参考。平台级工具入口（如 DeepSeek Harness）放在正式控制台导航，不添加到 `integrations/infinite-canvas` 的内部导航；没有部署服务时显示明确的未接入状态，不硬编码未运行的本机端口。
- **一个服务一个端口一个职责**：`services/publisher` 只管「账号托管 + 发布」，不掺文案生成/视频渲染；新引擎（如视频生产接入 MoneyPrinterTurbo）另起服务或独立部署，编排层负责串联。
- **服务间只通过 HTTP API 通信**，不互相 import 代码；共享类型放 `packages/`。
- **vendor 代码隔离**：上游移植代码只进 `services/*/src/vendor/`，必须保留文件头的出处与 License 注释；适配层（`adapters/`）是 vendor 与自有代码之间唯一桥梁。
- **数据归属**：各服务私有数据放自己的 `data/`（不入库）；编排层数据库（PostgreSQL）上线后成为全局唯一业务库。

### 2.3 命名规范

| 对象 | 规范 | 示例 |
|---|---|---|
| 目录/服务/包名 | kebab-case，服务用单数名词 | `publisher`、`shared-types` |
| npm 包名 | `@kirinbang/<name>` | `@kirinbang/publisher` |
| 文档文件 | 大写开头英文或中文名，放 `docs/` | `INTEGRATION-AITOEARN.md` |
| TypeScript | `PascalClass`、`camelFn`、`SNAKE_CONST`、`kebab-file.ts` | — |
| HTTP API | `/api/<资源复数>`，动作用 POST 子路径 | `/api/accounts/:id/check` |
| 环境变量 | 全大写下划线 | `SIGN_SERVER_URL` |

### 2.4 技术栈规范

| 层 | 选型 | 约定 |
|---|---|---|
| 服务端 | Node.js ≥20 + TypeScript | 服务统一 Fastify/Express + 集中 `config.ts` 读环境变量 |
| AI/视频流水线 Worker | Python 3.11+ | FFmpeg/whisper/爬虫类生态在 Python 侧，通过 HTTP/队列与服务通信 |
| 前端 | Next.js 15 + React + TypeScript | 正式控制台在 `apps/web`；`apps/console` 为已下线原型，画布保留独立运行时 |
| 包管理 | npm workspaces | 根目录统一 `npm install`；脚本用 `npm run build:publisher` 等别名 |
| 数据 | 起步 JSON 文件 → PostgreSQL + Redis | 存储实现可替换，接口不变 |
| 路径 | 一切相对路径锚定服务自身目录 | 用 `__dirname` 推导，禁止依赖启动 cwd |

### 2.5 配置与敏感信息规范 ⚠️

- 配置只从**环境变量**读取，模板提交为 `.env.example`，真实 `.env` **永不入库**
- **cookie / 账号登录态 / API Key 一律视为敏感数据**：只存 `data/`（已 gitignore），日志与 API 响应中必须脱敏（参考 `store.sanitize`）
- 上游硬编码的外部依赖（如验签服务器 IP）必须改为环境变量（参考 `SIGN_SERVER_URL`）

### 2.6 Git 规范

- 分支：`main`（可用）+ `feat/<name>` 短分支；不直接在 main 上做大改动
- Commit 信息：`<type>: <描述>`，type ∈ feat / fix / docs / refactor / chore / test
- submodule（`integrations/*`）与 reference（gitignore）不参与业务提交
- 提交前自查：`git status` 无 data/.env/构建产物混入

### 2.7 文档规范

| 内容 | 位置 |
|---|---|
| 计划/进度/规范 | `task.md`（唯一进度源，勾选框即状态） |
| 服务 API 与集成方案 | `docs/`（如 INTEGRATION-AITOEARN.md）+ 各服务 README |
| 调研报告 | `docs/`，文件名含主题 |
| 服务内部说明 | 服务目录内 `README.md`（快速开始 + 能力清单 + 注意事项） |

### 2.8 进度管理规范

- 完成一项：`[ ]` → `[x]`，重要项附完成日期与产物路径
- 新增工作项：进对应 Phase；不属于任何 Phase 的进「三、当前进度」的待办区
- **每周回顾一次**：进度勾选 + 风险表（第八章）重估
- 结构性变更（新增服务/目录/规范修改）：更新 task.md 第二章与 README 导航

---

## 三、当前进度（2026-09-04）

**已完成：**
- [x] Harness 麒麟帮品牌 UI（2026-09-05）：控制台导航与页面统一为「麒麟帮 AI 工作台」，连接设置收起、令牌遮罩、工作区扩展；独立工作台通过官方品牌槽位接入麒麟帮标识、深浅主题、内容策划/数字人脚本/发布运营/客户跟进入口，保留官方会话、模型设置与署名。启动器 `scripts/start-harness-branded.mjs` 沿用原用户数据，`scripts/start-dsh.sh` 已接入。浏览器已验证内嵌认证、配置保存、独立窗口、业务跳转、离线状态及 1440/800/390/320 宽度；未调用模型。业务入口为现有页面导航，不代表 Agent 自动执行业务已完成。
- [x] 控制台新增 DeepSeek Harness 选项（2026-09-05）：正式控制台 `apps/web` 侧栏「AI 工具」进入 `/deepseek-harness`；未配置地址时显示「待接入」并禁用打开操作，配置 `DEEPSEEK_HARNESS_URL` 后可打开独立工作台，地址已配置不代表服务在线。已移除误加到画布的入口；本次不包含后端安装或 Agent 适配。
- [x] 调研并锁定各环节成熟开源项目（第五章选型清单）
- [x] Clone AiToEarn 源码至 `reference/`，完成多平台托管能力分析
- [x] **集成 AiToEarn 多平台托管能力 → `services/publisher` 发布引擎**
  - [x] Playwright 扫码登录适配层（替代 Electron BrowserWindow）
  - [x] axios 请求适配层（替代 Electron net，行为逐条对齐）
  - [x] 小红书模块移植：视频/图文发布（定时/话题/@/位置/可见性）、看板、作品列表、评论、点赞、收藏
  - [x] 视频号模块移植：视频发布（DFS 分片上传→官方转码→创建作品）、看板、作品列表、评论
  - [x] HTTP API 14 个端点 + JSON 账号存储（cookie 脱敏输出）
  - [x] 编译通过 + 冒烟测试通过
- [x] **项目框架规范化（v2.2）**：monorepo 标准布局、根 workspaces、.gitignore/.editorconfig、
  根目录散落文件归位（控制台原型 → `apps/console/`，调研文档 → `docs/`，AiToEarn → `reference/`）
- [x] 正式管理端起步（并行开发）：`apps/web`（Next.js 15 + Prisma/PostgreSQL + BullMQ + JWT，
  内容状态机 schema 已落 prisma 迁移）——后续 Phase 2 在此推进

**待办（近期，按序）：**
- [ ] **v3.0 重构收尾（M1–M3 已完成 ✅ 2026-09-05，详见第十二章 + `docs/architecture-v3.md`）**：四系统平台化——数据模型重设计 → API/Worker → 前端接真实数据 → 数字人闭环
- [ ] publisher 真机验证：扫码登录 → 真实发布（账号管理已全量就绪：双平台可绑定✅、登录 job 实测通过✅、详情页看板/作品/评论互动齐备✅；待用户扫码绑定真实账号）
- [x] 自建小红书验签 ✅2026-09-05 提前完成：本地签名器（Playwright 页面内 _webmsxyw）为主、远程服务为备；实测真实账号登录态/资料/看板全通（作者公共验签服务已失效，弃用）
- [x] 抖音已移植（绑定/检查/资料/看板/话题 ✅ 2026-09-05；发布与作品/评论接口待补）；快手 / B站 待移植
- [ ] publisher cookie 定时保活 + 失效告警

**✅ 本地部署完成（2026-09-04，Windows 本机）**

| 服务 | 地址 | 状态 |
|---|---|---|
| apps/web 管理端 | http://localhost:3000（`/api/health` 三项全绿：app/postgres/redis） | ✅ 运行中 |
| web worker（BullMQ） | — | ✅ 运行中 |
| services/publisher | http://localhost:8600/health | ✅ 运行中 |
| apps/console 原型 | http://localhost:8090 | ✅ 运行中 |
| PostgreSQL 17 | Windows 服务 `postgresql-x64-17`，5432，库/角色 `kirinbang` | ✅ 运行中 |
| Redis 5.0.14（便携版） | 6379，`.tools/redis/` | ✅ 运行中 |
| Playwright Chromium | publisher 扫码登录用 | ✅ 已安装 |
| 灵感画布（infinite-canvas） | 生产构建产物挂载于 console 的 `/canvas/`，同源直达 | ✅ 已部署 |

- 一键启停：`bash scripts/dev-up.sh` / `bash scripts/dev-down.sh`（幂等）
- 管理员：`admin@kirinbang.local` / `kirinbang-admin-2026`（登录 API 验证通过）
- 网络代理 `127.0.0.1:10090` 已写入用户环境变量（含 NO_PROXY=localhost）
- 部署中顺手修复：`apps/web` worker.ts 一处 Prisma Json 类型错误、`hash-password.ts` 顶层 await 不兼容 CJS；已知问题：Redis 5.0 低于 BullMQ 建议的 6.2（当前可用，异常时换 Memurai）

---

## 四、专项 S1：卖房场景 · 画布驱动的文案与视频生成（2026-09-04 立项，**v3.0 起归档**：Canvas 降级为辅助工具，未完成条目不再推进；已完成成果保留在 /creation 工具 tab 与 video-gateway）

### 4.1 目标与决策

**目标**：文案生成与视频生成两个环节统一由**无限画布（infinite-canvas）**承担，并整合进控制台统一操作；全部模拟/示例数据换成**卖房（房产）场景**。

**架构决策**（经核实画布已有能力：`/canvas` 节点画布、`/image` 生图工作台、`/video` 视频创作台、`/prompts` 提示词库、OpenAI-compatible 网关配置、画布 JSON 导入导出、WebDAV 同步）：

| 环节 | 承担方 | 说明 |
|---|---|---|
| 文案生成 | 画布节点 + LLM | 在画布上用节点流「选题 → 卖房文案（标题/正文/标签/口播稿）」，提示词库存卖房模板 |
| 封面/配图生成 | 画布 `/image` 生图工作台 | 房源封面图、样板间图、对比图 |
| 视频生成 | 画布 `/video` 视频创作台 | 提示词 + videoModel（经 OpenAI-compatible 网关，可接可灵/即梦） |
| 成片合成（配音/字幕/BGM 批量混剪） | MoneyPrinterTurbo（不变） | 画布负责「创作/生成」，MPT 负责「批量合成」 |
| 发布 | services/publisher（不变） | 小红书/视频号托管发布 |

**控制台整合路径**（分两步走）：
1. **直达模式（原型期，先行）**：控制台导航直达画布对应模块 —— 「选题与文案」→ `/canvas/`（✅ 已完成），「视频生产」→ `/video`
2. **嵌入模式（体验升级）**：控制台内以 **iframe 同源嵌入**画布（已具备条件：画布产物与控制台同在 `:8090`，无跨域），保持单一入口的沉浸体验

**数据打通（远期）**：画布产物（文案/图片/视频）→ 画布 JSON 导出 或 本地 Agent（`@basketikun/canvas-agent`）→ 编排层内容库 → 审核 → publisher 发布。

### 4.2 任务清单

**A. 控制台整合**
- [x] S1-A1 ~~「视频生产」直达 /video~~ → 并入 S1-A2 创作中心 tab（2026-09-04）
- [x] S1-A2 创作中心上线：侧栏改为「内容生产管线」四步（选题库→文案·视频创作→审核→发布），创作中心 iframe 嵌入画布四模块（/canvas/、/image/、/video/、/prompts/ 可切换），文案+视频同一入口（2026-09-04）
- [ ] S1-A3 嵌入模式适配：画布在 iframe 内的布局自适应（移动/桌面）、主题跟随控制台

**B. 画布卖房场景配置**
- [x] S1-B1 生成后端已接入 runapi.to 网关（2026-09-04，密钥存 apps/web/.env 与画布本地存储，不入库）：后端 LLM（gpt-5.5 文案）✅实测可用；后端 VISION（智谱 glm-4v-flash 免费视觉，env 新增 VISION_* 字段）✅实测可用；画布双渠道：runapi（4 个 GPT + gpt-image-2）、智谱（glm-4v-flash 视觉）；✅ gpt-image-2 生图实测可用（2026-09-04 上游已开通定价，1024×1024 生成验证通过）；画布新增即梦渠道（火山方舟 seedream-4-0，key 有效但账号未开通模型，待方舟控制台激活）；**Seedance 2.0 视频已接入**：新建 `services/video-gateway`（:8610，画布 /videos 格式 ↔ 方舟异步任务接口转换，已实测链路通，待账号开通 doubao-seedance-2-0-260128）；渠道模型修正为 doubao-seedance-2-0-260128 + doubao-seedance-1-0-pro-250528（1.0 Pro 账号可见、开通即用）。全渠道配置已导出为可导入文件 `.tools/canvas-config.json`（含密钥，gitignored；画布配置页「导入配置」一键迁移到任意浏览器）
- [ ] S1-B2 预置「卖房内容工厂」示例画布（JSON，走画布「导入画布」功能）：节点流 = 房源信息 → 卖点提炼 → 多平台文案（小红书图文稿 / 视频号口播稿）→ 封面生图 → 视频生成
- [ ] S1-B3 提示词库预置卖房类提示词模板：房源种草文案、避坑指南、学区/通勤/按揭计算口播、封面图提示词、带看房视频脚本

**C. 卖房模拟数据（原型全面替换）**
- [x] S1-C1 控制台原型 mock 数据已全量换为卖房场景（2026-09-04）：
  - 选题库：「XX 小区南北通透三居室怎么卖得快」「第一次买房避坑的 5 个点」「学区房到底值不值」等
  - 内容生产管线任务：房源推广视频/图文（生成中、待审核）
  - 账号健康度：房产垂类账号（如「XX说房」「帮您挑好房」）
  - 发布日历与数据看板：带看量/咨询量/涨粉等房产运营指标口径
- [ ] S1-C2 示例素材：卖房封面图（可用生图工作台产出后回填原型）、房源视频 demo

**D. 验收标准（S1 完成的定义）**
1. ✅ 控制台内可完成「卖房选题 → 文案 → 封面图 → 视频」全流程（不经外部跳转或仅一次跳转）
2. ✅ 提示词库含 ≥6 个卖房模板，示例画布可一键导入并跑通节点流
3. ✅ 控制台原型所有 mock 数据均为卖房场景，无遗留生活类示例
4. ✅ 生成后端配置一次（画布配置页），文案/生图/视频三端共用

---

## 五、开源项目选型清单（已核实，2026-09）

### 5.1 内容生产引擎（文案 + 视频 + 剪辑）★核心

| 项目 | 地址 | 热度 | 用途 | 集成方式 |
|---|---|---|---|---|
| **MoneyPrinterTurbo** ⭐主力 | [harry0703/MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo) | 100k+ star | 输入主题→自动生成文案、匹配素材、TTS 配音、字幕、BGM，合成高清短视频；支持批量、多尺寸（9:16 竖屏）| Docker 部署，自带 **HTTP API + WebUI**，编排层直接调 API |
| **NarratoAI** | [linyqh/NarratoAI](https://github.com/linyqh/NarratoAI) | 活跃 | AI 影视解说路线：LLM 写解说文案 + 自动剪辑 + 配音 + 字幕一站式，MIT | 二开或作为解说类内容的生产引擎 |
| **pyJianYingDraft** | [GuanYixuan/pyJianYingDraft](https://github.com/GuanYixuan/pyJianYingDraft) | 活跃 | Python 生成剪映草稿，构建全自动批量混剪流水线（pip 安装）| 「精细混剪/模板剪辑」引擎；成片导出依赖本机剪映客户端，适合配一台 Windows 工作机 |

> 说明：MPT 内置免费素材库（Pexels/Pixabay）+ edge-tts，**图文成片路线成本≈0**；文生视频 API（可灵/即梦）作为可选增强，后接。

### 5.2 多平台自动发布引擎 ★核心（已自建集成）

| 项目 | 地址 | 热度 | 用途 | 状态 |
|---|---|---|---|---|
| **AiToEarn 平台模块（已移植）** ⭐主力 | [yikart/AiToEarn](https://github.com/yikart/AiToEarn) | 10k+ star | **API 级发布**（非浏览器自动化）：扫码托管 cookie → 平台私有 API 上传+创建作品；含看板/评论/点赞 | ✅ 小红书+视频号已移植到 `services/publisher`，抖音/快手/B站待移植 |
| social-auto-upload（备选） | [dreammis/social-auto-upload](https://github.com/dreammis/social-auto-upload)（[文档站](https://sap-doc.nasdaddy.com/)） | 12.7k+ star | Playwright 浏览器自动化上传，平台覆盖广 | 备选：当 API 直调被平台封堵时的降级通道 |
| Spreado | [BadKid90s/Spreado](https://github.com/BadKid90s/Spreado) | — | 全平台内容发布工具 | 备选 |
| MatrixMedia | [hanliang97/MatrixMedia](https://github.com/hanliang97/MatrixMedia) | — | Electron 视频矩阵工具（GUI+CLI），多账号批量分发 | 备选（桌面形态） |
| TurboPush | [xueyc1f/turbopush-website](https://github.com/xueyc1f/turbopush-website) | — | Tauri 桌面端，公众号文章/视频发布 + 定时 + 数据 | 备选（公众号场景补位） |

> 选型说明：AiToEarn 的发布走「平台 Web API 直调」，比逐页浏览器自动化更快更稳，登录态只需 cookie、可无头运行，故为主干。**关键依赖**：小红书 X-s/X-t 验签需远程签名服务（原版硬编码作者服务器，已改为 `SIGN_SERVER_URL` 可配置，生产需自建）；视频号无外部依赖。详见 `docs/INTEGRATION-AITOEARN.md`。

### 5.3 数据采集与运营分析

| 项目 | 地址 | 热度 | 用途 | 集成方式 |
|---|---|---|---|---|
| **MediaCrawler** ⭐主力 | [NanmiCoder/MediaCrawler](https://github.com/NanmiCoder/MediaCrawler) | 30k+ star | Playwright 采集小红书/抖音/快手/B站/微博/贴吧/知乎的笔记、评论、点赞数据；登录态缓存、代理池 | Python 项目，作为数据 Worker 定时跑，结果入库 PostgreSQL |
| **xhs** | [ReaJason/xhs](https://github.com/ReaJason/xhs)（[文档](https://reajason.github.io/xhs/)） | 活跃 | 小红书 Web API 的 Python SDK（含创作者平台发布接口）| API 级发布/采集小红书（签名易随改版失效，作增强手段与验签服务参考实现） |

### 5.4 选题 / 热点雷达

| 项目 | 地址 | 用途 |
|---|---|---|
| **NewsNow** | [ourongxing/newsnow](https://github.com/ourongxing/newsnow)（[在线实例](https://newsnow.busiyi.world/)） | 实时热榜聚合阅读器，自部署后作为选题源 |
| **DailyHotApi** | [imsyy/DailyHotApi](https://github.com/imsyy/DailyHotApi) | 今日热榜 API 服务，Vercel 可部署，编排层直接轮询 |
| **TrendRadar** | [SANSAN0/TrendRadar](https://github.com/SANSAN0/TrendRadar) | AI 驱动热点聚合 + 分析推送 |

### 5.5 基础设施层

| 环节 | 选型 | 地址 | 说明 |
|---|---|---|---|
| LLM 网关 | **one-api / new-api** | [songquanpeng/one-api](https://github.com/songquanpeng/one-api) · [QuantumNous/new-api](https://github.com/QuantumNous/new-api) | 多家 LLM 统一成 OpenAI 协议，多 key 轮询、成本统计、失败重试 |
| TTS 配音 | **edge-tts**（免费起步）→ **GPT-SoVITS** / CosyVoice | [RVC-Boss/GPT-SoVITS](https://github.com/RVC-Boss/GPT-SoVITS) | MPT 内置 edge-tts；要音色克隆再上 GPT-SoVITS（需 GPU） |
| LLM 工作流（可选） | **Dify** | [langgenius/dify](https://github.com/langgenius/dify) | 可视化编排文案生成工作流 |
| 低代码编排（备选） | n8n | — | 快速验证流水线用 |
| 灵感画布 | **Infinite Canvas** | `integrations/infinite-canvas`（submodule） | 选题与文案的画布式工作区，生产产物挂载于 `/canvas/` 同源访问（开发模式走 3001） |

### 5.6 商业产品对标（不开源，仅参考）
蚁小二（yixiaoer.cn）：多账号分发 + 团队管理 + 数据分析的商业 SaaS —— 对照检验功能完整度。

### 5.7 选型结论

- **已采纳：组合集成 + 关键能力自建移植**
  `DailyHotApi（选题）+ MoneyPrinterTurbo（文案+视频+剪辑）+ services/publisher（发布，AiToEarn 移植 ✅）+ pyJianYingDraft（精细混剪，可选）+ MediaCrawler（数据）+ one-api（LLM网关）`，自建轻量编排层串联。
- **已否决：AiToEarn 一体化**（Electron 桌面形态不利于服务端集成、变现任务市场用不上、黑盒程度高，仅作上游代码来源）

---

## 六、系统架构

```
  选题源                    管理后台（apps/console：原型 ✅ → Vue3 正式版）
 DailyHotApi ──┐           ┌────────────────────────────────┐
 TrendRadar    │           │  工作台│内容库│账号│发布计划│看板 │
               ▼           └───────────────┬────────────────┘
┌──────────────────────────────────────────▼───────────────────┐
│        编排层（自建，FastAPI + Celery + Redis + PostgreSQL）      │
│   选题调度 → 生产 → 人工审核(可选) → 定时发布 → 数据回采 → 反哺   │
└───┬──────────────┬──────────────────┬──────────────────┬──────┘
    ▼              ▼                  ▼                  ▼
┌─────────┐  ┌─────────────┐  ┌──────────────┐  ┌─────────────┐
│ one-api │  │ MoneyPrinter │  │ publisher    │  │ MediaCrawler│
│ LLM 网关 │  │ Turbo API   │  │（AiToEarn移植 │  │（数据回采/   │
│ (多模型) │  │ 文案/TTS/素材 │  │ API级发布:小红 │  │  竞品监控）  │
│         │  │ /字幕/合成   │  │ 书/视频号) ✅ │  │             │
└─────────┘  └──────┬──────┘  └──────────────┘  └──────┬──────┘
                    │   ┌─────────────┐                 │
                    └──►│ pyJianYing  │                 ▼
                        │ Draft 精细   │          PostgreSQL 数据仓库
                        │ 混剪(可选,   │                │
                        │ Windows机)  │                ▼
                        └─────────────┘        Metabase/Grafana 看板
                    各服务私有 data/ + 编排层对象存储（视频/素材）
```

**流水线**：热点入选 → MPT 生成成片（文案+配音+字幕+BGM）→（可选：剪映模板精修）→ 人工审核关卡 → publisher 定时发布小红书/视频号 → MediaCrawler 回采数据 → 看板分析 → 反哺选题。

---

## 七、分阶段实施计划（约 10~12 周）

### Phase 0：验证与选型（第 1 周）—— 大部分已完成
- [x] P0-1 核对 AiToEarn License（MIT，vendor 署名保留）
- [x] P0-3 social-auto-upload 竞品分析完成（降级为备选）
- [x] P0-5 AiToEarn 能力验证完成（直接采用了其平台模块）
- [x] P0-6 LLM API 选型完成（GLM/DeepSeek，接 one-api）
- [ ] P0-2 跑通 MoneyPrinterTurbo：Docker 部署，生成 3 条测试视频，评估质量与耗时
- [ ] P0-4 跑通 MediaCrawler：爬取指定关键词的小红书笔记数据并入库
- [ ] P0-7 准备硬件：1 台服务器（Linux，Docker 跑引擎）+ 可选 1 台 Windows 工作机（剪映导出/扫码登录）
- **里程碑：四大核心引擎全部跑通 demo**

### Phase 1：引擎服务化 + 最小闭环（第 2~3 周）
- [x] P1-1 发布引擎已自建：`services/publisher`（AiToEarn 多平台托管能力移植，14 个 HTTP API）✅ 2026-09-04
- [ ] P1-1b publisher 真机验证：扫码登录 → 真实发布 1 条视频到小红书 + 视频号（需人工扫码）
- [ ] P1-2 统一数据库设计：内容表、任务表、账号表、发布记录表、数据快照表（publisher 账号存储从 JSON 切到 PostgreSQL）
- [ ] P1-3 打通最小闭环：一个主题 → MPT 成片 → 调 publisher API 发布到小红书+视频号（手动触发）
- [ ] P1-4 登录态方案落地：cookie 定时保活（/check 接口）+ 失效告警
- [ ] P1-5 自建小红书验签服务（替换作者公共服务，`SIGN_SERVER_URL` 切换）
- **里程碑：一条命令跑完「生成→发布」全流程**

### Phase 2：编排层与管理端（第 4~6 周）
> 文案/视频生成的创作端已立项走专项 S1（第四章），Phase 2 负责承接画布产物进入审核与发布流水线。
- [ ] P2-1 任务队列与状态机：选题→生产→待审→待发→已发→数据回采（`apps/web` 的 prisma
  ContentStatus/JobType 已有雏形，在此之上实现 worker 调度）
- [ ] P2-2 选题模块：接 DailyHotApi 热榜，人工挑选 + LLM 批量扩写选题
- [ ] P2-3 人工审核关卡（可配置「发布前必审/免审」）：文案与成片预览、改后重渲
- [ ] P2-4 管理前端：推进 `apps/web`（Next.js 正式版，参考 `apps/console` 原型交互）
- [ ] P2-5 多平台文案差异化：同一主题生成小红书风/视频号口播稿两版（Prompt 模板挂 one-api 后的 LLM）
- [ ] P2-6 ~~接入 Infinite Canvas 作为选题工作区~~ → 升级为专项 S1（第四章）：文案+视频生成统一走画布并整合进控制台
- **里程碑：在界面上完成「选热点→审内容→发出去」日常操作**

### Phase 3：无人值守与防风控（第 7~8 周）⚠️ 高风险区
- [ ] P3-1 定时发布计划：错峰、每日每账号限量、随机延时、拟人化参数
- [ ] P3-2 失败处理：发布结果确认（检测是否真正发出）、截图留证、重试策略、人工介入入口
- [ ] P3-3 监控告警：任务堆积/Cookie 失效/API 余额不足 → 钉钉/企微/邮件通知
- [ ] P3-4 小号压力测试：连续 7 天无人值守自动发布，观察账号健康度（限流/警告）
- **里程碑：7 天无人值守成功率 ≥ 95%，主账号无异常**

### Phase 4：数据看板与反哺（第 9~10 周）
- [ ] P4-1 MediaCrawler 定时回采自家内容数据入库
- [ ] P4-2 看板：部署 **Metabase/Grafana 连 PostgreSQL**（不自研图表），账号总览、爆款内容、涨粉曲线、最佳发布时间
- [ ] P4-3 内容日历（已发/待发/草稿）
- [ ] P4-4 数据反哺：基于互动率生成选题建议；竞品爆款监控
- **里程碑：看板能回答「哪类内容在涨粉、什么时候发效果最好」**

### Phase 5：扩展（第 11~12 周，可选）
- [ ] P5-1 publisher 移植抖音/快手/B站模块（上游 `reference/AiToEarn` 已有实现）
- [ ] P5-2 精细混剪流水线：pyJianYingDraft + 剪映模板 + Windows 工作机自动导出
- [ ] P5-3 文生视频增强：接入可灵/即梦 API 替换 MPT 素材匹配环节
- [ ] P5-4 多账号矩阵：分组管理、文案差异化（防搬运判定）
- [ ] P5-5 音色升级：GPT-SoVITS 克隆专属音色（需 GPU）

---

## 八、风险与应对

| 风险 | 等级 | 应对 |
|---|---|---|
| 小红书验签依赖第三方服务器（AiToEarn 作者公共服务，可能下线/限流） | 🔴 高 | Phase 1 自建签名服务；`SIGN_SERVER_URL` 已配置化可即时切换；视频号不受影响 |
| 平台风控/封号（API 直调被识别） | 🔴 高 | 单账号每日限量、发布间隔随机化；小号先试 7 天；保号优先；重要账号保留人工发布选项 |
| 平台接口改版 → publisher/MediaCrawler 失效 | 🔴 高 | 跟踪 AiToEarn 上游更新同步移植（reference 目录 diff）；social-auto-upload 浏览器自动化作降级通道；告警+人工兜底 |
| License/合规（部分项目禁商用或仅供学习声明） | 🟡 中 | 引入前核对 License；爬虫类仅采自有账号与公开数据，遵守平台条款 |
| 生成内容同质化、质量不稳 | 🟡 中 | 人工审核关卡；Prompt 模板迭代；多版本生成择优 |
| 剪映导出依赖本机客户端 | 🟢 低 | 精混剪走 Windows 工作机；常规内容走 MPT 服务端渲染 |

---

## 九、成本预估（月度，MVP 规模）

| 项目 | 预估 |
|---|---|
| LLM 文案（日均 50 篇，GLM/DeepSeek） | ¥50~200 |
| TTS（edge-tts） | ¥0 |
| 视频素材（Pexels/Pixabay 免费 API） | ¥0 |
| 文生视频（可选，可灵/即梦） | ¥0.5~5/条，按需 |
| 服务器（Linux 2C4G）+ 可选 Windows 工作机 | ¥100~400 |
| **合计（不含文生视频）** | **约 ¥150~600/月** |

---

## 十、验收标准（MVP Definition of Done）

1. ✅ 热点选题一键进入生产，MPT 自动产出文案包 + 成品竖屏视频
2. ✅ 扫码绑定小红书、视频号各 1 个账号（publisher `/api/accounts/login`），Cookie 保活 ≥ 7 天
3. ✅ 定时自动发布成功率 ≥ 95%，失败有告警与留证
4. ✅ 发布后自动回采数据，Metabase 看板可见
5. ✅ 全流程有日志、可重试、可人工介入

---

## 十一、后续迭代方向（暂不排期）

- 评论自动回复 / 私信管理（publisher 已具备评论 API 基础；两平台 vendor 均无 DM 能力，需新工程）
- 多租户 SaaS 化
- 对标商业产品：蚁小二功能对齐

---

## 十二、v3.0 内容获客系统重构（2026-09-05 立项，进行中）

> 架构详见 `docs/architecture-v3.md`。四系统：① 内容生产中心 ② 数字人工厂 ③ 发布管理 ④ 客户线索 CRM。
> 三阶段：平台化（本阶段）→ 半自动 Agent → 全自动。
> 关键决策：Canvas 降级为辅助工具；CRM 第一阶段人工录入；数字人直奔即梦自动生成（先 spike 验证方舟数字人接口，无则走 Seedance 参考图降级链路）；Prisma schema 重设计（DB 无生产数据，直接 migrate reset）。

### M0 — 定位与文档（0.5 天）
- [x] task.md 升级 v3.0（定位、四系统、S1 归档）
- [x] `docs/architecture-v3.md`：四系统边界、ER 概览、复用/弃用清单

### M1 — 数据模型重设计（Prisma v2，1~2 天）✅ 2026-09-05
- [x] 新 schema：Topic / ContentTask（8 态状态机 + versions Json）/ Persona / VideoAsset / PublishTask / Lead / Conversation / Message；User / AuditLog / SocialAccount / MetricSnapshot / TaskJob 保留
- [x] `migrate reset` 验证 + seed（管理员账号）

### M2 — 后端 API + Worker（3~4 天）
- [x] spike：方舟 Seedance 无独立数字人接口；官方路径为**即梦 OmniHuman 1.0/1.5**（即梦 CV API，docs 85621：单图 + 音频 → 口型同步口播视频，前置「主体识别」步骤），M4 需在 video-gateway 增加 OmniHuman 通道 + TTS 音频生成（2026-09-05）
- [x] API：topics / content-tasks（状态机流转）/ personas / video-assets / publish-tasks / leads（CRUD+状态流转）/ dashboard/summary 改口径
- [x] worker：保留 copy-generation；新增 video-generation（persona 参考图+口播稿 → video-gateway → 轮询 → VideoAsset）；新增 publish（到点调 publisher /publish/video 回写记录，视频下载到 PUBLISH_FILES_DIR 共享目录）

### M3 — 前端接真实 API（3~4 天）✅ 2026-09-05
- [x] 删除 sample-data 空壳，dashboard/topics/creation/review/publishing 接新 API（tsc + next build + 本地冒烟全通过）
- [x] 新增 /personas 数字人管理、/leads 客户中心（列表+详情+状态流转+聊天人工录入）；/creation/[id] 任务详情页（文案修订/视频生成/发布排期/job 记录）
- [x] app-shell 导航改：总览 / 内容中心 / 数字人工厂 / 账号管理 / 客户中心 / 数据洞察 / 设置；徽标改轮询 /api/dashboard/summary

### M4 — 数字人自动生成 + 收尾（视 spike 结果）
- [ ] video-gateway 扩展数字人参数（avatar/voice/script）
- [ ] 真机闭环：选 Persona + 选题 → 自动成片 → 进发布队列
- [ ] 发布真机验证 + MetricSnapshot 回采

**验收**：录选题 → 生成文案 →（数字人）生成视频 → 审核 → 定时发布 → 线索录入与跟进，全程系统内走通。

---

*使用方式：每完成一项将 `[ ]` 改为 `[x]`；每周回顾一次进度与风险表；结构性变更同步更新第二章规范与 README。*
