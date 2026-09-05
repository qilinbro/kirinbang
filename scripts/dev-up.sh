#!/usr/bin/env bash
# 一键启动本地全部服务（幂等：已运行的服务自动跳过）
# 用法：bash scripts/dev-up.sh
set -u
cd "$(dirname "$0")/.."
export PATH="/c/Program Files/nodejs:$PATH"

log() { echo -e "\033[36m[dev-up]\033[0m $*"; }

port_up() { netstat -ano 2>/dev/null | grep ":$1 " | grep -q LISTENING; }

# Windows 下检查 node 进程是否在跑（Git Bash 无 pgrep）
node_proc_running() { wmic process where "name='node.exe'" get CommandLine 2>/dev/null | grep -q "$1"; }

# 1. PostgreSQL（Windows 服务，开机自启，这里只做检查）
if sc query postgresql-x64-17 2>/dev/null | grep -q RUNNING; then
  log "PostgreSQL 17      : 已运行 (5432)"
else
  log "PostgreSQL 17      : 未运行！请手动启动服务：net start postgresql-x64-17"
fi

# 2. Redis（.tools/redis 便携版）
if port_up 6379; then
  log "Redis              : 已运行 (6379)"
else
  if [ -f .tools/redis/redis-server.exe ]; then
    (cd .tools/redis && ./redis-server.exe --port 6379 >/dev/null 2>&1 &)
    sleep 2
    port_up 6379 && log "Redis              : 启动成功 (6379)" || log "Redis              : 启动失败！"
  else
    log "Redis              : 缺少 .tools/redis/redis-server.exe（见 scripts/README.md 安装说明）"
  fi
fi

# 3. apps/web（Next.js 正式管理端 :3000）
if port_up 3000; then
  log "web 管理端         : 已运行 (3000)"
else
  (cd apps/web && PUBLISHER_INTERNAL_TOKEN=kirinbang-local-internal-token npm run start >/tmp/kb-web.log 2>&1 &)
  sleep 6
  port_up 3000 && log "web 管理端         : 启动成功 http://localhost:3000" || { log "web 启动失败，日志：/tmp/kb-web.log"; }
fi

# 4. apps/web worker（BullMQ 队列消费）
if node_proc_running "src/worker.ts"; then
  log "web worker         : 已运行"
else
  (cd apps/web && npm run worker >/tmp/kb-worker.log 2>&1 &)
  sleep 3
  node_proc_running "src/worker.ts" && log "web worker         : 启动成功" || log "web worker         : 启动失败，日志：/tmp/kb-worker.log"
fi

# 5. services/publisher（多平台托管发布引擎 :8600）
if port_up 8600; then
  log "publisher 发布引擎 : 已运行 (8600)"
else
  (cd services/publisher && PUBLISHER_INTERNAL_TOKEN=kirinbang-local-internal-token npm run build >/dev/null 2>&1)
  (cd services/publisher && PUBLISHER_INTERNAL_TOKEN=kirinbang-local-internal-token node dist/index.js >/tmp/kb-publisher.log 2>&1 &)
  sleep 3
  port_up 8600 && log "publisher 发布引擎 : 启动成功 http://localhost:8600/health" || log "publisher          : 启动失败，日志：/tmp/kb-publisher.log"
fi

# 6. 无限画布（静态生产构建 :8090/canvas/）
if port_up 8090; then
  log "无限画布           : 已运行 (8090/canvas/)"
else
  (node scripts/serve-console.js 8090 >/tmp/kb-canvas.log 2>&1 &)
  sleep 2
  port_up 8090 && log "无限画布           : 启动成功 http://localhost:8090/canvas/" || log "无限画布           : 启动失败"
fi

# 7. services/video-gateway（即梦 Seedance 视频网关 :8610）
if port_up 8610; then
  log "video-gateway      : 已运行 (8610)"
else
  [ -d services/video-gateway/dist ] || (cd services/video-gateway && npm run build >/dev/null 2>&1)
  (node services/video-gateway/dist/index.js >/tmp/kb-vg.log 2>&1 &)
  sleep 2
  port_up 8610 && log "video-gateway      : 启动成功 http://localhost:8610/health（即梦 Seedance 2.0）" || log "video-gateway      : 启动失败，日志：/tmp/kb-vg.log"
fi

# 8. integrations/media-parser（国内平台解析器 :8051）
if port_up 8051; then
  log "media-parser        : 已运行 (8051)"
else
  if [ -f integrations/media-parser/.venv/Scripts/python.exe ]; then
    (MEDIA_PARSER_INTERNAL_TOKEN=kirinbang-local-downloader-token integrations/media-parser/.venv/Scripts/python.exe integrations/media-parser/app.py >/tmp/kb-media-parser.log 2>&1 &)
    sleep 2
    port_up 8051 && log "media-parser        : 启动成功 http://localhost:8051/api/health" || log "media-parser        : 启动失败，日志：/tmp/kb-media-parser.log"
  else
    log "media-parser        : 缺少 Python 虚拟环境"
  fi
fi

# 9. services/media-downloader（yt-dlp 视频解析下载 :8620）
if port_up 8620; then
  log "media-downloader    : 已运行 (8620)"
else
  (cd services/media-downloader && npm run build >/dev/null 2>&1)
  (cd services/media-downloader && MEDIA_PARSER_URL=http://127.0.0.1:8051 YT_DLP_PATH=../../.tools/yt-dlp.exe DOWNLOADER_INTERNAL_TOKEN=kirinbang-local-downloader-token node dist/index.js >/tmp/kb-downloader.log 2>&1 &)
  sleep 2
  port_up 8620 && log "media-downloader    : 启动成功 http://localhost:8620/health" || log "media-downloader    : 启动失败，请安装 yt-dlp；日志：/tmp/kb-downloader.log"
fi

# 8. DeepSeek Harness（dsh Web UI :3080）
if port_up 3080; then
  log "dsh Harness       : 已运行 (3080)"
else
  (bash scripts/start-dsh.sh >/dev/null 2>&1 &)
  log "dsh Harness       : 后台启动中 http://127.0.0.1:3080"
fi

echo ""
log "健康检查："
curl -s -o /dev/null -w "  web       /api/health -> %{http_code}\n" http://localhost:3000/api/health
curl -s -o /dev/null -w "  publisher /health      -> %{http_code}\n" http://localhost:8600/health
curl -s -o /dev/null -w "  canvas    /canvas/        -> %{http_code}\n" http://localhost:8090/canvas/
curl -s -o /dev/null -w "  video-gw  /health      -> %{http_code}\n" http://localhost:8610/health
curl -s -o /dev/null -w "  downloader /health    -> %{http_code}\n" http://localhost:8620/health
curl -s -o /dev/null -w "  parser     /api/health -> %{http_code}\n" http://localhost:8051/api/health
