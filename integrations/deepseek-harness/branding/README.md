# 麒麟帮 AI 工作台品牌层

基于 DeepSeek Harness 0.1.2-rc.1 的展示插件。不复制或修改 node_modules，不改模型请求、Agent 权限、已有工作区和会话。保留官方来源与 MIT 许可。

## 已定制

- 官方 sidebar.brand.mark / sidebar.brand.name / conversation.hero.brand.mark 槽位替换为麒麟帮标识与业务入口。
- theme.overrideTokens 为浅色、深色同时提供品牌色。
- 官方 sidebar.footer.action 增加返回控制台与引擎署名。
- 标题、图标、首页主内容替换；保留新会话、工作区、模型、权限和官方密钥引导。
- 四个业务入口仅导航到 `/topics`、`/personas`、`/publishing`、`/leads`，不自动执行任何业务动作。

## 启动

```bash
npm ci --prefix integrations/deepseek-harness
node scripts/start-harness-branded.mjs
```

在仓库根目录执行，或继续使用 `bash scripts/start-dsh.sh`。默认端口 3080，默认返回控制台 `http://localhost:3000`，通过 `DSH_PORT` / `KIRINBANG_CONSOLE_ORIGIN` 调整。
品牌启动器沿用原 `dsh web` 的用户目录，不使用网关 wrapper 的独立 DSH_HOME。它仅添加展示插件，生成的绝对路径补丁放入被忽略的 `data/`，访问令牌直接写入被忽略的 `apps/web/harness.config.json`。如 `.env` 显式配置了 DEEPSEEK_HARNESS_URL/TOKEN，仍以环境变量为准。

## 验证与升级

`node --test integrations/deepseek-harness/branding/brand.test.js` 验证插件注册、业务路径和来源署名。
`node --import tsx --test apps/web/scripts/harness-browser-url.test.ts` 验证本机 iframe 主机名归一化。

品牌标识通过官方槽位注入。上游没有标题文案槽位，使用仅观察 title 的 observer 保留会话标题后缀；主题 CSS 对 HeroShell 的少量选择器依赖 0.1.2-rc.1，升级官方包必须重新截图验收。浏览器测试覆盖 1440 / 800 / 390 / 320 宽度、深浅主题、内嵌认证、设置保存、独立窗口和离线状态。

## 安全边界

仅本机使用。工作台可以执行代码；品牌更换不增加隔离能力，不应直接公网暴露。真实模型密钥仍由官方设置管理。本次验证不发送对话，不产生模型调用费用。
