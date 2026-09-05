import { timingSafeEqual } from 'node:crypto';
import express from 'express';
import { HarnessRuntime } from './runtime.js';

export function createApp(runtime: HarnessRuntime, token: string) {
    const app = express();
    app.disable('x-powered-by');
    app.use((req, res, next) => {
        res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
        const received = Buffer.from(req.headers.authorization || '');
        const expected = Buffer.from(`Bearer ${token}`);
        if (received.length !== expected.length || !timingSafeEqual(received, expected)) { res.status(401).json({ error: 'Unauthorized' }); return; }
        next();
    });
    app.get('/health', async (_req, res) => { res.json({ data: await runtime.status() }); });
    app.post('/start', async (_req, res) => { res.json({ data: await runtime.start() }); });
    app.post('/stop', async (_req, res) => { res.json({ data: await runtime.stop() }); });
    app.post('/launch', async (_req, res) => {
        try { res.json({ url: await runtime.launch() }); }
        catch { res.status(503).json({ error: 'Harness is not ready' }); }
    });
    return app;
}
