import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { HarnessRuntime, parseLaunchUrl, probe } from './runtime.js';

const origin = 'http://127.0.0.1:3081';
test('launch parser accepts only the exact owned origin and one token', () => {
    assert.equal(parseLaunchUrl(`dsh web: ${origin}/?token=test-secret`, origin), `${origin}/?token=test-secret`);
    for (const value of ['http://example.com/?token=x', `${origin}/api?token=x`, `${origin}/?token=`, `${origin}/?token=x&token=y`, `${origin}/?token=x&next=a`, 'http://user:pass@127.0.0.1:3081/?token=x']) {
        assert.equal(parseLaunchUrl(`dsh web: ${value}`, origin), null);
    }
    assert.equal(parseLaunchUrl(`untrusted: ${origin}/?token=x`, origin), null);
});
test('health requires official authentication and the real boot document', async () => {
    let calls = 0;
    const fetcher = (async (_url, init) => {
        calls++;
        if (calls === 1) return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': 'dsh-auth-test=secret; HttpOnly; Path=/' } });
        assert.equal((init?.headers as Record<string, string>).cookie, 'dsh-auth-test=secret');
        assert.equal(init?.redirect, 'manual');
        return new Response('<script>window.__DSH_BOOT__={}</script>');
    }) as typeof fetch;
    await probe(`${origin}/?token=x`, fetcher);
    assert.equal(calls, 2);
    for (const status of [200, 401, 500]) await assert.rejects(probe(`${origin}/?token=x`, (async () => new Response('unrelated', { status })) as typeof fetch));
});
test('missing dependencies fail safely and never expose a launch URL', async () => {
    const runtime = new HarnessRuntime({ integration: path.resolve('missing-harness-for-test'), harnessPort: 3081 });
    assert.equal((await runtime.start()).state, 'error');
    assert.equal((await runtime.status()).online, false);
    await assert.rejects(runtime.launch());
    assert.equal((await runtime.stop()).state, 'stopped');
    assert.equal(JSON.stringify(runtime.snapshot()).includes('token'), false);
});
test('gateway rejects missing/wrong bearer before any operation', async () => {
    const runtime = new HarnessRuntime({ integration: path.resolve('missing-harness-for-test'), harnessPort: 3081 });
    const server = createApp(runtime, 'test-internal-secret').listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    const port = (server.address() as { port: number }).port;
    try {
        for (const endpoint of ['/health', '/start', '/stop', '/launch']) {
            const method = endpoint === '/health' ? 'GET' : 'POST';
            for (const authorization of ['', 'Bearer wrong']) assert.equal((await fetch(`http://127.0.0.1:${port}${endpoint}`, { method, headers: { authorization } })).status, 401);
        }
        const response = await fetch(`http://127.0.0.1:${port}/health`, { headers: { authorization: 'Bearer test-internal-secret' } });
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.equal((await response.json()).data.state, 'stopped');
    } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
});
test('occupied port is not adopted or killed', async () => {
    const integration = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../integrations/deepseek-harness');
    const server = createServer().listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    const port = (server.address() as { port: number }).port;
    const runtime = new HarnessRuntime({ integration, harnessPort: port });
    try {
        const [a, b] = await Promise.all([runtime.start(), runtime.start()]);
        assert.equal(a.online, false); assert.equal(b.active, false);
        await runtime.stop();
        assert.equal(server.listening, true);
    } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
