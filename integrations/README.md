# 集成模块

## Infinite Canvas

路径：integrations/infinite-canvas

Infinite Canvas 作为麒麟帮的“灵感画布 / 选题与文案”工作区接入，用于整理参考图、提示词、素材节点和图像/视频生成结果。它保持独立的 React + Vite 应用边界，避免与运营控制台共享未经确认的本地数据结构。

### 本地使用（已部署，推荐）

控制台的「选题与文案」导航直达画布，无需单独启动：

```
http://localhost:8090/canvas/
```

该路由由 `scripts/serve-console.js` 托管本目录 `web/dist` 的**生产构建产物**
（构建命令见 `scripts/README.md`；依赖已安装，产物已就绪）。
首次使用时，在画布的配置页面填入自己的 OpenAI-compatible Base URL 和 API Key。
API Key 默认由画布保存在浏览器本地，接入麒麟帮后端前仍需单独设计凭证托管和权限策略。

### 二次开发（修改画布本身时）

```bash
cd integrations/infinite-canvas/web
# 开发地址 http://127.0.0.1:3001/canvas（带热更新）
MSYS_NO_PATHCONV=1 MSYS2_ENV_CONV_EXCL=VITE_BASE VITE_BASE=/canvas npx vite --host 127.0.0.1 --port 3001
# 改完重新构建产物（注意：Git Bash 下必须带 MSYS_NO_PATHCONV=1，否则 /canvas 被转换成 Windows 路径导致白屏）
MSYS_NO_PATHCONV=1 MSYS2_ENV_CONV_EXCL=VITE_BASE VITE_BASE=/canvas npx vite build
```

### 与首页的关系

首页控制台中的“选题与文案”导航直达画布（`/canvas/`，同源无端口跳转）。运营控制台负责内容任务、审核和发布计划；Infinite Canvas 负责灵感探索、参考素材编排和 AI 生成实验。后续通过导出文件或明确的 API 合同传递内容，不直接读写对方的内部 store。

### 更新上游

该目录是 Git 子模块。更新前先确认新版本的路由、构建产物和本地存储格式，再执行以下命令：

git -C integrations/infinite-canvas fetch origin
git -C integrations/infinite-canvas checkout <commit-or-tag>
git add integrations/infinite-canvas

当前接入基线：ccf5477（上游仓库 basketikun/infinite-canvas）。项目许可证为 MIT，但其中的模型权重、插件、第三方 API 和生成内容仍需分别核验授权。
