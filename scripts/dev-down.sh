#!/usr/bin/env bash
# 停止本地全部服务（Redis/Node 服务；PostgreSQL 为系统服务不处理）
# 用法：bash scripts/dev-down.sh
set -u
export PATH="/c/Program Files/nodejs:$PATH"

echo "[dev-down] 停止 Node 服务（web/worker/publisher/画布）..."
taskkill //F //IM node.exe 2>/dev/null | head -3

echo "[dev-down] 停止 Redis..."
taskkill //F //IM redis-server.exe 2>/dev/null | head -2

echo "[dev-down] 完成。"
