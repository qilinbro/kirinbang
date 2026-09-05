import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchConfig, root } from './config.js';
import path from 'node:path';

test('isolates credentials and fixes telemetry and permission defaults', () => {
    const config = launchConfig({ PATH: 'bin', AUTH_SECRET: 'private', DATABASE_URL: 'private', DEEPSEEK_API_KEY: 'model-key', DSH_PERMISSION_MODE: 'danger-full-access', DSH_TELEMETRY_MODE: 'FULL', NODE_OPTIONS: '--inspect' });
    assert.equal(config.env.AUTH_SECRET, undefined);
    assert.equal(config.env.DATABASE_URL, undefined);
    assert.equal(config.env.NODE_OPTIONS, undefined);
    assert.equal(config.env.DEEPSEEK_API_KEY, 'model-key');
    assert.equal(config.env.DSH_PERMISSION_MODE, 'workspace-write');
    assert.equal(config.env.DSH_TELEMETRY_DISABLED, '1');
    assert.equal(config.workspace, path.join(root, 'data/workspace'));
});

test('validates port without silently choosing another listener', () => {
    for (const DSH_PORT of ['0', '65536', 'abc', '30.5']) assert.throws(() => launchConfig({ DSH_PORT }));
    assert.equal(launchConfig({ DSH_PORT: '3090' }).port, 3090);
});
