import { existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { launchConfig, root } from './config.js';

const envFile = path.join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const config = launchConfig();
mkdirSync(config.env.DSH_HOME, { recursive: true, mode: 0o700 });
mkdirSync(config.workspace, { recursive: true, mode: 0o700 });
for (const key of Object.keys(process.env)) delete process.env[key];
Object.assign(process.env, config.env);
process.chdir(config.workspace);
const cli = path.join(root, 'node_modules/@deepseek-ai/dsh/lib/bin.js');
process.argv = [process.execPath, cli, 'web', '--host', '127.0.0.1', '--port', String(config.port), '--no-open'];
let stopping = false;
function shutdown() {
    if (stopping) return;
    stopping = true;
    if (process.connected) process.disconnect();
    if (process.listenerCount('SIGTERM')) process.emit('SIGTERM');
    else process.exit(0);
}
// IPC allows the official disposer to run on Windows, where kill() is abrupt.
process.on('message', message => { if (message === 'shutdown') shutdown(); });
process.on('disconnect', shutdown);
await import(pathToFileURL(cli).href);
