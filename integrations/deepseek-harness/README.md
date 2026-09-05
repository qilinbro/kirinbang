# DeepSeek Harness Runtime

当前线上展示使用「麒麟帮 AI 工作台」品牌层，入口与部署见 [branding/README.md](branding/README.md)。品牌启动器沿用现有 dsh 用户目录；下面独立 wrapper / gateway 的数据隔离说明仅适用于 `npm start`，两种启动方式不要混用数据目录。

官方项目：https://github.com/deepseek-ai/deepseek-harness ，MIT。
固定 npm 版本：`@deepseek-ai/dsh@0.1.2-rc.1`；依赖闭包由本目录 `package-lock.json` 锁定，不修改上游源码。

## 安装

要求 Node.js 24 或以上。在本目录执行 `npm ci`，控制台网关见 `../../services/harness-gateway/README.md`。
独立调试可执行 `npm start`，这会使用官方 CLI，并在终端输出包含访问令牌的地址。不要分享或保存该地址到公共日志。

## 配置与数据

- `.env` 可设置 `DSH_PORT` 和 `DEEPSEEK_API_KEY`，不入库。也可在官方 Web UI 的 Settings / Models 配置提供商与密钥。
- `data/home` 是独立 `DSH_HOME`，保存官方配置、凭据和会话；`data/workspace` 是默认工作目录。均不入库。
- wrapper 只保留操作系统、代理和本服务显式模型密钥，不继承平台数据库、登录或发布凭据。
- 固定监听 `127.0.0.1`，关闭遥测；新会话沿用官方 `workspace-write` 与 `ask` 权限默认值。
- 管理员可在官方 UI 调整权限。本设置不是完整系统隔离：部分读取和网络访问不被工作目录限制。不要装载不可信插件，不要执行不可信任务。
- Windows 下初始化脚本会收紧本目录 data 的访问权限；迁移到其他机器后应再次运行初始化。
- 这是开发预览版，不是通过安全审计的生产服务；不支持直接公网暴露或共享给不可信用户。

## 生命周期

网关用 IPC 请求官方 SIGTERM 清理流程，Windows 下不直接强杀运行中的任务树。网关连接断开时 wrapper 同样请求退出。官方退出流程有自己的限时清理逻辑，停止前请保存工作。

## 验证

`npm test` 只验证配置隔离和端口校验，不会调用付费模型。平台集成不复制既有 LLM 密钥，实际对话需另行配置并验证。
