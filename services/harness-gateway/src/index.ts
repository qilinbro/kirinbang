import { createApp } from './app.js';
import { config } from './config.js';
import { HarnessRuntime } from './runtime.js';

const runtime = new HarnessRuntime(config);
const server = createApp(runtime, config.token).listen(config.port, '127.0.0.1', () => {
    console.log(`Harness gateway listening on 127.0.0.1:${config.port}`);
});
let closing = false;
async function shutdown() {
    if (closing) return;
    closing = true;
    server.close();
    await runtime.stop();
    server.closeAllConnections();
}
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
server.on('error', () => { console.error('Harness gateway could not listen'); process.exitCode = 1; });
