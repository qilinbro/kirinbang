#!/usr/bin/env bash
# 启动麒麟帮 AI 工作台，保留现有 Harness 用户目录和模型配置。
# 用法：bash scripts/start-dsh.sh （已运行则跳过；UI 更新后需重启 Harness）
set -u
cd "$(dirname "$0")/.."
export PATH="/c/Program Files/nodejs:$PATH"
export https_proxy=${https_proxy:-http://127.0.0.1:10090}
export http_proxy=${http_proxy:-http://127.0.0.1:10090}

LOG=/tmp/kb-dsh.log

if ! netstat -ano 2>/dev/null | grep ":3080 " | grep -q LISTENING; then
  (node scripts/start-harness-branded.mjs > "$LOG" 2>&1 &)
  # 启动器仅记录就绪状态，令牌直接写入受忽略的配置文件。
  for _ in $(seq 1 40); do
    grep -q "Kirinbang workbench ready" "$LOG" 2>/dev/null && break
    sleep 2
  done
fi

echo "麒麟帮 AI 工作台：http://localhost:3000/deepseek-harness"
