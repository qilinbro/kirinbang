# kirinbang v3 架构：内容获客系统

> 版本：v3.0（2026-09-05 立项）
> 定位变更：从「AI 内容生产工具」→「现有人工 SOP 数字化的业务运营平台」

## 一、定位

kirinbang 不是单纯的内容生产工具，而是把现有人工运营流程（豆包出提示词 → 即梦生成数字人视频 → 人工发布 → 私信转化 → Excel 管客户）数字化，形成**内容获客系统**：

```
内容获客系统 = 内容生产 + 多平台分发 + 私域承接 + 销售线索管理
```

开发顺序：**先平台化（把 Excel + 人工流程搬进系统），再叠加 Agent 自动化**（半自动 → 全自动）。Agent 与私信抓取后置到第二/三阶段。

## 二、四大核心系统

| 系统 | 职责 | 承载 |
|---|---|---|
| 1. 内容生产中心 Content Studio | 选题 → 文案 → 提示词 → 视频素材 → 成片的任务化管理 | `apps/web` 新 ContentTask 模型 + worker（copy-generation 已有，video-generation 新增） |
| 2. 数字人工厂 Digital Human Pipeline | Personas 人物库（参考图/声音/风格/定位），内容任务指定数字人出片 | `apps/web` Persona 模型 + `services/video-gateway`（即梦 Seedance，参考图透传已有；数字人接口待 spike） |
| 3. 发布管理中心 Publisher | 内容资产 → 发布任务 → 平台账号 → 发布记录 + 数据回采 | `services/publisher`（已就绪，不改动）+ 新 PublishTask 模型 |
| 4. 客户线索 CRM | 线索录入 → 跟进 → 状态流转（新线索→已联系→意向→成交→失败）→ 聊天记录 | `apps/web` 新 Lead/Conversation/Message 模型；第一阶段人工录入，私信抓取后置 |

## 三、三阶段路线

1. **平台化**：用户/账号、数字人管理、内容任务、视频资产、发布管理、线索 CRM 全部 CRUD 化，人工流程全程在系统内走通。
2. **半自动**：业务 Agent（内容生产/销售/数据优化），一句话生成任务流程 → 人工确认 → 执行。
3. **全自动**：定时 Agent 闭环（找热点 → 生产 → 发布 → 分析 → 优化）。

## 四、Canvas 的位置（降级）

无限画布不再作为核心投入。保留 :8090 作为 `/creation` 页的一个辅助工具 tab（LLM 试验/生图/提示词库）。未来 Canvas 的演进方向是 **Workflow 可视化只读视图**（展示 Agent 任务流），不是用户拖拽编辑器。ComfyUI 切换计划（ui.md v1.1）同样搁置。

## 五、数据模型（Prisma schema v2，重设计）

```
User ── createdBy ──┐
AuditLog            │
                    ▼
Topic ──► ContentTask ◄── personaId ── Persona（数字人工厂）
              │  versions: Json[]（替代 ContentVersion 表）
              ├── jobs: TaskJob[]（COPY_GENERATION / VIDEO_GENERATION / PUBLISH / METRICS_COLLECTION）
              ├── videos: VideoAsset[]（url / provider=video-gateway / externalTaskId / status）
              ├── publishTasks: PublishTask[]（platform / publisherAccountId / scheduledAt / externalPublishId）
              └── metrics: MetricSnapshot[]（保留）

Lead（CRM）── sourceContentId ──► ContentTask
  └── conversations: Conversation[] ── messages: Message[]（第一阶段人工录入，预留私信抓取）
```

状态机简化为 8 态：
`DRAFT → COPY_GENERATING → COPY_READY → VIDEO_GENERATING → VIDEO_READY → IN_REVIEW → APPROVED → PUBLISHED`（任一步可 → FAILED）

SocialAccount 保留（publisher 侧账号的镜像/映射），发布账号以 publisher 的账号 id 为准。

## 六、服务与端口（不变）

| 服务 | 端口 | 变化 |
|---|---|---|
| apps/web + worker | 3000 | API/schema 重写，页面接真实数据 |
| services/publisher | 8600 | 不变 |
| services/video-gateway | 8610 | 扩展数字人参数（M4） |
| 无限画布 | 8090 | 降级为辅助工具，不再投入 |
| PostgreSQL / Redis | 5432 / 6379 | 不变 |

## 七、复用 / 弃用清单

- **保留**：publisher 全部、video-gateway、auth/JWT/中间件/限流、BullMQ 基建、账号管理两页、worker copy-generation 逻辑
- **重写**：Prisma schema、contents 相关 API、空壳页面（sample-data 删除）
- **降级**：无限画布、apps/console 原型（归档）
- **后置**：Agent 三件套、私信抓取（publisher 两平台 vendor 均无 DM 能力，属新工程）、ComfyUI

## 八、验收（第一阶段完成定义）

一条完整人工流程可全程在系统内走通：录选题 → 生成文案 →（数字人）生成视频 → 审核 → 定时发布到小红书/视频号 → 线索录入与跟进。
