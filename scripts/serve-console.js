#!/usr/bin/env node
/**
 * 仅托管 infinite-canvas 的生产构建产物（/canvas/）。
 * 画布来自 integrations/infinite-canvas 的生产构建产物（见 scripts/README.md 构建命令）。
 * 用法：node scripts/serve-console.js [port]   默认 8090
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.argv[2] || '8090', 10);
const CONSOLE_ROOT = path.join(__dirname, '..', 'apps', 'console');
const CANVAS_ROOT = path.join(
  __dirname,
  '..',
  'integrations',
  'infinite-canvas',
  'web',
  'dist',
);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function serveStatic(res, root, urlPath, spaFallback) {
  let filePath = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
  // 防目录穿越
  if (!path.resolve(filePath).startsWith(path.resolve(root))) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    if (!spaFallback) {
      res.writeHead(404);
      return res.end('Not Found');
    }
    filePath = path.join(root, 'index.html'); // SPA 回退
    if (!fs.existsSync(filePath)) {
      res.writeHead(404);
      return res.end('canvas 未构建：请先执行 scripts/README.md 中的画布构建命令');
    }
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

http
  .createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);

    // 灵感画布（生产构建产物，SPA 回退）
    if (urlPath === '/canvas' || urlPath.startsWith('/canvas/')) {
      const sub = urlPath === '/canvas' ? '/' : urlPath.slice('/canvas'.length);
      return serveStatic(res, CANVAS_ROOT, sub, true);
    }

    // 控制台原型
    serveStatic(res, CONSOLE_ROOT, urlPath, true);
  })
  .listen(PORT, () => {
    console.log(`console 原型 : http://127.0.0.1:${PORT}`);
    console.log(`灵感画布     : http://127.0.0.1:${PORT}/canvas/`);
  });
