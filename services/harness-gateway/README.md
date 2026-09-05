# Harness Gateway

麒麟帮控制台到官方 DeepSeek Harness 的本机管理层，端口 8630。仅在 `127.0.0.1` 监听，不提供 CORS，不作为公网服务。

## 快速开始

在仓库根目录：

```bash
npm install
npm ci --prefix integrations/deepseek-harness
npm run setup:harness
npm run start:harness
```

Node.js >=24。初始化脚本生成随机共享令牌，写入本服务和 `apps/web` 的 `.env`，保留其他配置；默认工作台端口为 3081，避免接管已有 3080 实例。也可通过 `DSH_PORT` 初始化为其他空闲端口。
控制台需要重新启动以读取环境变量，然后访问 `http://localhost:3000/deepseek-harness`。管理员可启动、停止、刷新状态和打开官方工作台。

网关启动不会自动启动 Harness；必须在控制台主动启动。无自动重试、自动重启或按端口杀进程。网关只管理自己创建的子进程，不接管手动运行的实例。

## 配置

| 变量 | 用途 |
| --- | --- |
| HARNESS_GATEWAY_PORT | 本机网关端口，默认 8630 |
| HARNESS_INTERNAL_TOKEN | 与控制台一致的内部 Bearer 密钥，必填 |
| DSH_PORT | 官方工作台端口，模板与初始化默认 3081 |
| HARNESS_GATEWAY_URL | 仅控制台设置，必须为回环 HTTP 地址 |

模型密钥属于官方运行时，请在官方 Settings / Models 配置，或放入 `integrations/deepseek-harness/.env`。状态接口不读取或返回模型密钥。

## 接口

所有内部接口都要求 `Authorization: Bearer <HARNESS_INTERNAL_TOKEN>`。

| 方法与路径 | 行为 |
| --- | --- |
| GET /health | 进程状态和工作台真实认证检查 |
| POST /start | 幂等启动官方 CLI，返回 starting |
| POST /stop | 请求官方清理退出，当前任务会被中断 |
| POST /launch | 仅供控制台服务端取得官方认证跳转地址 |

`/health` 检查在 5 秒内完成：先交换官方启动令牌获取 HttpOnly cookie，再验证含 `__DSH_BOOT__` 的页面；401 不视为在线。状态只有 stopped / starting / running / stopping / error，不含凭据、启动 URL 或原始子进程日志。

控制台接口为 `GET /api/harness`、兼容 `GET /api/harness/health`、`POST /api/harness/{start,stop,launch}`。所有操作只允许 ADMIN；POST 校验 Origin 与 APP_ORIGIN 一致。旧 PUT 任意地址配置已停止提供，旧 `harness.config.json` 不再读取。

打开工作台使用管理员授权后的无缓存、无 Referer 303 跳转。官方访问令牌仅用于此跳转，不出现在状态 JSON 或页面 HTML；浏览器随后换取官方 cookie。该 cookie 按官方规则独立存在，退出麒麟帮不会撤销它；共享电脑请关闭/清理工作台会话，不要开放服务端口。当前只支持在服务所在电脑浏览，不支持远程浏览器访问。

## 测试与限制

`npm run test:harness`（根目录）运行配置、状态脱敏、认证、CSRF、端口占用测试。浏览器回归覆盖启动、停止确认、重复启动、打开工作台、离线状态与移动布局，不调用模型。

官方开发预览版为 0.1.2-rc.1。默认工作目录不是完整安全隔离，管理员拥有执行代码的能力。生产 Docker/公网反向代理和模型调用验收不在本次接入范围内。
