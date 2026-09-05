# kirinbang 管理端 UI 规格说明（ui.md）

> 版本：v1.1（2026-09-05）
> **v1.1 变更记录（用户决策）**：
> 1. **空壳模式先行**：全部页面改为「示例数据（卖房场景）+ 『空壳模式』标注」，后端 API 连接后置。真实 API 版页面已提交存档（commit `4f1a6e1 feat(apps/web): 管线式管理端 UI——真实 API 版基线`），切回即用（revert 本次空壳提交即可恢复）。
> 2. **创作工作台计划切换 ComfyUI**：/creation 页当前仍内嵌无限画布（:8090），架构上改为「WORKBENCH_TABS 配置常量」，换 ComfyUI 时替换该配置与目标服务即可；ComfyUI 接入待单独任务（部署、工作流模板、与管线数据打通）。
> 3. 示例数据统一收敛在 `src/lib/sample-data.ts`（卖房场景），接 API 时按页替换数据源。
> 4. `PATCH /api/contents/[id]`（审核通过/驳回）已就绪，空壳期未被调用，API 接入时直接用。
>
> 载体：`apps/web`（Next.js 15 正式管理端）
> 决策记录（已确认）：**apps/web 正式端 · 浅色清爽（延续原型风）· 管线步骤式导航 · ~~真实 API 优先~~ → v1.1 改为空壳先行**
> 原型阶段（apps/console）结束，视觉语言由 admin.css 沉淀延续。

---

## 一、信息架构

```
麒麟帮 · 内容工作台（:3000，登录后进入）
│
├── ▦ 总览工作台            /dashboard
│
├── ── 内容生产管线 ──
├── ① 选题库               /topics        录入选题 → 触发 LLM 文案生成（真实任务）
├── ② 文案 · 视频创作       /creation      生成结果查看 + 无限画布内嵌（生图/视频/提示词）
├── ③ 内容审核             /review        COPY_READY/REVIEW_REQUIRED 队列 → 通过/驳回
├── ④ 定时发布             /publishing    排期日历 + 新建排期（→ publisher 分发）
│
├── ── 运营 ──
├── ◎ 账号管理             /accounts      扫码托管账号（已有，保留）
├── ⌁ 数据洞察             /insights      状态分布/产能统计（真实数据聚合）
│
└── ── 系统 ──
    ⚙ 设置                 /settings      生成后端/发布引擎状态展示（只读，二期）
```

侧栏沿用现有深绿底白字（admin.css `.sidebar`），管线四步带 ①②③④ 序号徽标强化流程感。

## 二、设计规范（延续 admin.css 变量体系）

| 项 | 规范 |
|---|---|
| 主色 | 深绿 `#2e6b49` / 强调绿 `#4c9b68`（已有 --accent 体系） |
| 底色 | 页面 `#f6f8f6`，卡片白底 + 1px `var(--line)` + 圆角 8px |
| 字体 | 系统栈（Inter/PingFang SC），标题 16-28px / 正文 12-13px / 辅助 10-11px |
| 状态色 | 进行中=紫 `#7d6abb`、成功/可用=绿 `#429161`、待办/警示=橙 `#d98b4b`、失败=红 `#c64d46`、草稿=灰 `#89919a` |
| 布局 | `.page-content` 最大 1180px 居中；卡片网格 gap 16px |
| 嵌入画布 | iframe 同源 `http://localhost:8090/canvas/...`，容器白卡圆角、内高 ≥820px、深色底 `#151719` |
| 空状态 | `.empty-state`：图标 + 标题 + 引导文案 + 主行动按钮 |

### 内容状态映射（ContentStatus → UI）

| status | 显示 | 色点 | 归属页面 |
|---|---|---|---|
| DRAFT | 草稿 | 灰 | 选题库 |
| GENERATING_COPY | 文案生成中 | 紫 | 选题库（进度）/ 总览管线 |
| COPY_READY | **待审核** | 橙 | 审核（主队列）/ 创作中心 |
| GENERATING_ASSETS / RENDERING | 素材/渲染中 | 紫 | 创作中心 |
| REVIEW_REQUIRED | 待人工复核 | 橙 | 审核 |
| APPROVED | 已通过 | 绿 | 发布（可排期） |
| SCHEDULED | 已排期 | 绿 | 发布日历 |
| PUBLISHING / PUBLISHED | 发布中/已发布 | 绿 | 发布/洞察 |
| COLLECTING_METRICS | 数据回收中 | 紫 | 洞察 |
| FAILED | 失败 | 红 | 全列表可见 + 重试入口（二期） |

## 三、页面明细

### 3.0 布局壳 AppShell（改造现有）
```
┌──────────┬──────────────────────────────┐
│ 麒麟帮    │  麒麟帮 / {当前页名}   ● 真实数据 │
│ ─────────│──────────────────────────────│
│ ▦ 总览    │                              │
│ ─管线─    │        page-content          │
│ ①选题库   │                              │
│ ②创作     │                              │
│ ③审核(4)  │  ← 侧栏项可带待办数徽标         │
│ ④发布     │                              │
│ ─运营─    │                              │
│ ◎账号     │                              │
│ ⌁数据     │                              │
│ ──        │                              │
│ 用户/退出  │                              │
└──────────┴──────────────────────────────┘
```
- 数据源：`GET /api/dashboard/summary`（徽标：③=pendingReview、④=upcoming 数）
- 顶栏右侧保留「仅展示真实服务数据」服务状态点（改为实时探 `/api/health`）

### 3.1 /dashboard 总览工作台
```
┌ 指标行（4 卡，真实 summary）────────────────────┐
│ 已发布 28 │ 待审核 4 │ 生成任务中 3 │ 托管账号 2   │
├ 生产管线可视化（真实计数标注）──────────────────┤
│ ①选题(全部) → ②创作(生成中n) → ③审核(待审n) → ④发布(已排n) │
├ 近期内容（GET /api/contents?pageSize=6）────────┤
│ 标题 | 平台 | 状态徽章 | 更新时间 | →            │
└ 即将发布（summary.upcoming 前 5 条）────────────┘
```

### 3.2 /topics ①选题库（管线起点，真实任务触发）
```
┌ 新建选题卡（POST /api/contents → 202 返回任务）─┐
│ [选题输入 textarea：房源/主题描述（卖房示例占位）] │
│ 平台多选：☑小红书 ☑视频号（chip）                │
│ [ 提交选题 → 进入生成 ]                          │
├ 内容列表（GET /api/contents 分页 + 状态筛选）────┤
│ 卡片：标题/选题摘要 · 平台 · 状态徽章 · 任务进度   │
│ （GENERATING_COPY 轮询 jobs 状态；COPY_READY →  │
│   「去审核」按钮跳 /review）                      │
└──────────────────────────────────────────────┘
```
- 提交即真实创建 Content + 入队 LLM 文案生成（worker 调 runapi gpt-5.5）
- 生成中条目 5s 轮询刷新；列表支持状态筛选 tabs（全部/生成中/待审核/已发布）

### 3.3 /creation ②文案·视频创作
```
┌ 生成结果区（COPY_READY 内容的 versions 展示）────┐
│ 标题 / 正文 / 话题标签（LLM 真实产物）│ 复制全文    │
├ 画布工作台 tab（同源 iframe，高度 820px）────────┤
│ [无限画布/canvas/] [生图/image/] [视频/video/]   │
│ [提示词库/prompts/]                              │
└ 说明条：配置见画布配置页；渠道=runapi/智谱/即梦    │
```
- tab 切换改 iframe.src（客户端组件）
- 生成结果与画布并列：左边看 LLM 文案，右边进画布做图/视频

### 3.4 /review ③内容审核
```
┌ 审核队列（status=COPY_READY + REVIEW_REQUIRED）──┐
│ 内容卡：标题 + 正文预览(截断) + 平台 + 生成时间    │
│ [✓ 通过]（PATCH action=approve → APPROVED）       │
│ [✗ 驳回]（action=reject → DRAFT，填原因→auditLog）│
└ 空状态：「暂无待审核内容，去选题库开始生产」       │
```
- **需新增 API**：`PATCH /api/contents/[id]`，body `{action:"approve"|"reject", reason?}`
- 房产合规提示条固定在页头（不得承诺升值/回报）

### 3.5 /publishing ④定时发布
```
┌ 即将发布时间线（summary.upcoming + 分页查询）────┐
│ ▸ 09-05 19:00 房贷利率解读口播 · 视频号 · [取消]  │
├ 可排期内容（APPROVED/COPY_READY 列表）──────────┤
│ 选内容 → 选平台(xiaohongshu/shipinhao) → 选时间   │
│ （POST /api/contents/[id]/schedules）            │
└ 提示：到期由 publisher 引擎自动分发；时间须未来    │
```

### 3.6 /accounts ◎账号管理（已有，微调）
- 保留现有扫码绑定/列表/详情（works/comments）
- 导航归入「运营」组；详情页返回链接改为新导航

### 3.7 /insights ⌁数据洞察
```
┌ 产能卡（真实计数）────────────────────────────┐
│ 累计内容 n │ 已发布 n │ 审核通过率 n% │ 失败 n   │
├ 状态分布条形（各 status 计数横向条）───────────┤
├ 平台分布（contents.platforms 展开计数）────────┤
└ 说明：明细看板（播放/涨粉）待 Phase 4 MediaCrawler 回采后上线 │
```
- 数据源：`GET /api/contents?pageSize=100` 前端聚合（二期换统计 API）

## 四、API 对照与缺口

| 页面 | 依赖 API | 状态 |
|---|---|---|
| 全部 | /api/auth/*、/api/health | ✅ 已有 |
| 总览/洞察 | /api/dashboard/summary、/api/contents | ✅ 已有 |
| 选题库 | POST/GET /api/contents、/api/jobs/[id] | ✅ 已有 |
| 创作 | /api/contents（versions）+ iframe :8090 | ✅ 已有 |
| 审核 | GET /api/contents?status=…、**PATCH /api/contents/[id]** | ⚠️ PATCH 需新增 |
| 发布 | POST /api/contents/[id]/schedules、summary.upcoming | ✅ 已有（取消排期二期） |

## 五、实施批次

- [x] B1 设计确认（4 项决策）+ 本文档
- [x] B2 壳与导航：AppShell 管线化（徽标为示例值）、/dashboard 总览 ✅2026-09-05
- [x] B3 管线页：/topics、/creation（示例数据空壳；真实 API 版已存档于 commit 4f1a6e1，接入时切换）✅2026-09-05
- [x] B4 审核+发布：PATCH API 已就绪 + /review、/publishing（空壳）✅2026-09-05
- [x] B5 收尾：/insights、/settings、空状态、响应式 ✅2026-09-05
- [x] B6 验收（空壳）：管理员登录，6 页巡检全部渲染正常；真实 API 全流程验收待接入后执行 ✅2026-09-05

## 六、验收标准

1. 侧栏为「总览+管线四步+运营」结构，③④带真实待办徽标
2. /topics 提交选题后 30~120s 内能看到真实 LLM 生成的标题/正文/标签（runapi gpt-5.5）
3. /review 通过的内容出现在 /publishing 可排期列表；排期成功状态变 SCHEDULED
4. /creation 内画布四模块可切换且正常渲染（同源 :8090）
5. 所有列表页有空/加载/错误三态；无 mock 数据混入（卖房示例仅作占位提示文案）
6. `npm run build` 通过；页面均走真实 API（失败时显示错误框，不静默编造数据）

## 七、边界（本期不做）

- 审核`通过`后的成片渲染工作流（MPT 集成在 Phase 2 后段）
- 发布执行的定时触发器（当前 SCHEDULED 状态即终点，触发由编排层任务承接）
- 播放/涨粉明细看板（待 MediaCrawler 数据回采，Phase 4）
- 多语言/深色主题
