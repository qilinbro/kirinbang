import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const integration = path.join(root, 'integrations/deepseek-harness');
const port = Number(process.env.DSH_PORT || 3080);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid DSH_PORT');
const cli = path.join(integration, 'node_modules/@deepseek-ai/dsh/lib/bin.js');
if (!existsSync(cli)) throw new Error('Install integrations/deepseek-harness dependencies first');
const data = path.join(integration, 'data');
mkdirSync(data, { recursive: true });
const patchFile = path.join(data, 'branding.patch.json');
writeFileSync(patchFile, JSON.stringify([
    { id: 'ui-brand-official', disabled: true },
    { insert: [{ id: 'kirinbang-brand', name: pathToFileURL(path.join(integration, 'branding/index.js')).href }] },
]), { mode: 0o600 });
const consoleOrigin = new URL(process.env.KIRINBANG_CONSOLE_ORIGIN || 'http://localhost:3000');
if (!['http:', 'https:'].includes(consoleOrigin.protocol) || consoleOrigin.username || consoleOrigin.password) throw new Error('Invalid console origin');
const child = spawn(process.execPath, [cli, '--profile', 'web', '--patch', patchFile, '--host', '127.0.0.1', '--port', String(port), '--no-open'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, KIRINBANG_CONSOLE_ORIGIN: consoleOrigin.origin },
});
const lines = createInterface({ input: child.stdout });
lines.on('line', line => {
    const match = line.match(/^dsh web: (\S+)/);
    if (!match) return;
    const url = new URL(match[1]);
    if (url.origin !== `http://127.0.0.1:${port}` || !url.searchParams.get('token')) return;
    const destination = process.env.KIRINBANG_PREVIEW === '1' ? path.join(data, 'brand-preview.json') : path.join(root, 'apps/web/harness.config.json');
    let saved = {};
    if (existsSync(destination)) saved = JSON.parse(readFileSync(destination, 'utf8'));
    writeFileSync(destination, JSON.stringify({ ...saved, url: url.origin, token: url.searchParams.get('token'), savedAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
    console.log(`Kirinbang workbench ready on port ${port}; access configuration updated.`);
});
child.stderr.on('data', chunk => {
    const text = String(chunk).replace(/(token=)[^\s)]+/gi, '$1[redacted]');
    process.stderr.write(text);
});
child.on('error', () => { console.error('Kirinbang workbench launch failed'); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code || 0; });
process.on('SIGINT', () => child.kill('SIGTERM'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
