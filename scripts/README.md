# scripts/ —— 运维与初始化脚本

## 常用

| 脚本 | 用途 |
|---|---|
| `dev-up.sh` | 一键启动本地全部服务（幂等，已运行的自动跳过） |
| `dev-down.sh` | 停止本地服务（Node 全部 + Redis；PostgreSQL 系统服务不动） |
| `serve-console.js` | 静态托管无限画布生产构建产物 `/canvas/`（控制台原型已移除） |

```bash
bash scripts/dev-up.sh     # 启动
bash scripts/dev-down.sh   # 停止
```

## 本地环境清单（Windows）

| 组件 | 位置/说明 |
|---|---|
| Node.js ≥20 | `C:\Program Files\nodejs`（winget: OpenJS.NodeJS.LTS） |
| PostgreSQL 17 | Windows 服务 `postgresql-x64-17`，端口 5432；超户密码 `kirinbang_dev_2026`（本地开发用）；应用库/角色均为 `kirinbang` |
| Redis 5.0.14 | 便携版 `.tools/redis/`（gitignore），端口 6379 无密码；BullMQ 建议 ≥6.2，5.0 可用，如遇队列问题换 Memurai |
| Playwright Chromium | publisher 扫码登录用，已安装到 `%LOCALAPPDATA%\ms-playwright` |

## 网络代理（外网加速）

本机代理 `http://127.0.0.1:10090` 已写入用户环境变量（HTTP_PROXY/HTTPS_PROXY/NO_PROXY，
localhost 不走代理）与 `~/.bashrc`。git/npm/curl 默认走代理。

Playwright 下载加速（如需重装浏览器）：

```bash
PLAYWRIGHT_DOWNLOAD_HOST=https://cdn.npmmirror.com/binaries/playwright npx playwright install chromium
```

## Redis 便携版安装（一次性，已完成）

```bash
mkdir -p .tools && cd .tools
curl -L -o redis.zip https://github.com/tporadowski/redis/releases/download/v5.0.14.1/Redis-x64-5.0.14.1.zip
unzip redis.zip -d redis
```

## 灵感画布构建（一次性，已完成）

控制台的 `/canvas/` 路由托管画布生产产物（`integrations/infinite-canvas/web/dist`）。
更新画布（或更新子模块）后重新构建：

```bash
cd integrations/infinite-canvas/web
# MSYS_NO_PATHCONV=1 必须带：防止 Git Bash 把 /canvas 转换成 C:/Program Files/Git/canvas（会导致白屏）
MSYS_NO_PATHCONV=1 MSYS2_ENV_CONV_EXCL=VITE_BASE VITE_BASE=/canvas npx vite build
```

## 管理员账号

`apps/web` 管理员（本地）：`admin@kirinbang.local` / `kirinbang-admin-2026`
（重置方式：`apps/web` 下 `npm run hash-password <新密码>`，再 UPDATE `"User"` 表）
