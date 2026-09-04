import express from 'express';
import { CONFIG } from './config';
import { router } from './routes';

const app = express();
app.use(express.json({ limit: '20mb' }));

function requireInternalToken(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!CONFIG.internalToken) {
    return res.status(503).json({ success: false, error: '发布服务未配置内部鉴权令牌' });
  }
  const authorization = req.header('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token || token !== CONFIG.internalToken) {
    return res.status(401).json({ success: false, error: '未授权的发布服务请求' });
  }
  return next();
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'kirinbang-publisher', time: new Date().toISOString() });
});

app.use('/api', requireInternalToken, router);

// 统一错误处理
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[error]', err?.stack || err);
  res.status(500).json({ success: false, error: err?.message || String(err) });
});

app.listen(CONFIG.port, () => {
  console.log('==============================================');
  console.log('  kirinbang publisher 多平台托管发布引擎');
  console.log('  多平台能力移植自 AiToEarn (MIT)');
  console.log('==============================================');
  console.log(`  监听端口   : http://127.0.0.1:${CONFIG.port}`);
  console.log(`  数据目录   : ${CONFIG.dataDir}`);
  console.log(`  验签服务   : ${CONFIG.signServerUrl || '(未配置，小红书验签接口不可用)'}`);
  console.log(`  支持平台   : 小红书 / 微信视频号`);
  console.log('  API 文档   : 见 docs/INTEGRATION-AITOEARN.md');
  console.log('==============================================');
});
