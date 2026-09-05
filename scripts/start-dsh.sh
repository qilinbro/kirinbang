#!/usr/bin/env bash
# 启动 DeepSeek Harness (dsh) Web UI 并把地址+token 写入 apps/web/harness.config.json
# 用法：bash scripts/start-dsh.sh   （幂等：已在 3080 运行则仅刷新配置）
set -u
cd "$(dirname "$0")/.."
export PATH="/c/Program Files/nodejs:$PATH"
export https_proxy=${https_proxy:-http://127.0.0.1:10090}
export http_proxy=${http_proxy:-http://127.0.0.1:10090}

LOG=/tmp/kb-dsh.log

if ! netstat -ano 2>/dev/null | grep ":3080 " | grep -q LISTENING; then
  (npx -y @deepseek-ai/dsh web --no-open --port 3080 > "$LOG" 2>&1 &)
  # 等待启动完成（输出带 token 的地址）
  for _ in $(seq 1 40); do
    grep -q "dsh web: http" "$LOG" 2>/dev/null && break
    sleep 2
  done
fi

# 从日志提取 token 并写入配置
LINE=$(grep -a "dsh web: http" "$LOG" 2>/dev/null | tail -1)
TOKEN=$(echo "$LINE" | grep -o "token=[^ ]*" | cut -d= -f2)
if [ -n "$TOKEN" ]; then
  export PATH="/c/Program Files/nodejs:$PATH"
  node -e "
const fs=require('fs');
fs.writeFileSync('apps/web/harness.config.json', JSON.stringify({url:'http://127.0.0.1:3080', token:'$TOKEN', savedAt:new Date().toISOString()}, null, 2));
console.log('harness 配置已更新（token '+('$TOKEN'.slice(0,6))+'…）');
"
else
  echo "未从日志解析到 token（服务可能仍在启动），稍后重跑本脚本"
fi
