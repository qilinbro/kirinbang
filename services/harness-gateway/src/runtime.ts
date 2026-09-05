import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline';

export type State = 'stopped' | 'starting' | 'running' | 'stopping' | 'error';
export type Status = { state: State; online: boolean; installed: boolean; active: boolean; port: number; startedAt: string | null; message: string | null };
type Options = { integration: string; harnessPort: number };
export function parseLaunchUrl(line: string, origin: string): string | null {
    const match = line.match(/^dsh web: (\S+)/);
    if (!match) return null;
    try {
        const url = new URL(match[1]);
        if (url.origin !== origin || url.pathname !== '/' || url.username || url.password || url.hash) return null;
        if ([...url.searchParams.keys()].some(key => key !== 'token') || url.searchParams.getAll('token').length !== 1 || !url.searchParams.get('token')) return null;
        return url.href;
    } catch { return null; }
}

async function portAvailable(port: number) {
    return new Promise<boolean>(resolve => {
        const server = createServer();
        server.once('error', () => resolve(false));
        server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
    });
}

// A 401 is not healthy: complete the official token-to-cookie exchange first.
export async function probe(launchUrl: string, fetcher: typeof fetch = fetch) {
    const url = new URL(launchUrl);
    const signal = AbortSignal.timeout(5000);
    const exchange = await fetcher(url, { redirect: 'manual', signal });
    await exchange.body?.cancel();
    const cookie = exchange.headers.getSetCookie().map(value => value.split(';', 1)[0]).filter(value => value.startsWith('dsh-auth-')).join('; ');
    if (exchange.status !== 303 || exchange.headers.get('location') !== '/' || !cookie) throw new Error('Authentication failed');
    const page = await fetcher(url.origin, { headers: { cookie }, redirect: 'manual', signal });
    const html = await page.text();
    if (!page.ok || !html.includes('__DSH_BOOT__')) throw new Error('Workbench unavailable');
}

export class HarnessRuntime {
    private child: ChildProcess | null = null;
    private state: State = 'stopped';
    private launchUrl: string | null = null;
    private startedAt: string | null = null;
    private message: string | null = null;
    private operation: Promise<unknown> = Promise.resolve();
    private startupTimer: NodeJS.Timeout | null = null;
    private healthCheck: Promise<Status> | null = null;
    readonly origin: string;
    constructor(private readonly options: Options) {
        this.origin = `http://127.0.0.1:${options.harnessPort}`;
    }
    private installed() { return existsSync(path.join(this.options.integration, 'node_modules/@deepseek-ai/dsh/lib/bin.js')); }
    snapshot(): Status {
        return { state: this.state, online: this.state === 'running', installed: this.installed(), active: this.child !== null, port: this.options.harnessPort, startedAt: this.startedAt, message: this.message };
    }
    private enqueue<T>(action: () => Promise<T>): Promise<T> {
        const next = this.operation.then(action, action);
        this.operation = next.catch(() => undefined);
        return next;
    }
    start() {
        return this.enqueue(async () => {
            if (this.child) return this.snapshot();
            if (!this.installed()) { this.state = 'error'; this.message = 'Harness dependencies are not installed'; return this.snapshot(); }
            if (!await portAvailable(this.options.harnessPort)) { this.state = 'error'; this.message = 'Harness port is occupied; the existing process was not changed'; return this.snapshot(); }
            this.state = 'starting'; this.message = null; this.launchUrl = null;
            const child = spawn(process.execPath, [path.join(this.options.integration, 'src/index.js')], {
                cwd: this.options.integration, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
                env: { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|USERPROFILE|HOME|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|PROGRAMFILES|PROGRAMFILES\(X86\)|PROGRAMDATA|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS|HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|NO_PROXY)$/i.test(key))), DSH_PORT: String(this.options.harnessPort) },
            });
            this.child = child;
            this.startedAt = new Date().toISOString();
            const finish = (failed: boolean) => {
                if (this.child !== child) return;
                if (this.startupTimer) clearTimeout(this.startupTimer);
                this.startupTimer = null;
                this.state = this.state === 'stopping' ? 'stopped' : 'error';
                this.message = this.state === 'stopped' ? null : failed ? 'Harness failed to start' : 'Harness exited unexpectedly';
                this.child = null; this.launchUrl = null; this.startedAt = null;
            };
            child.once('error', () => finish(true));
            child.once('exit', () => finish(false));
            // Never forward child output: upstream may print credentials or model content.
            const stdout = createInterface({ input: child.stdout! });
            stdout.on('line', line => {
                if (this.child !== child || this.state === 'stopping') return;
                const url = parseLaunchUrl(line.replace(/\u001b\[[0-9;]*m/g, ''), this.origin);
                if (url) {
                    this.launchUrl = url;
                    if (this.startupTimer) clearTimeout(this.startupTimer);
                    this.startupTimer = null;
                    void this.status();
                }
            });
            child.stderr!.resume();
            this.startupTimer = setTimeout(() => {
                if (this.child === child && !this.launchUrl) { this.state = 'error'; this.message = 'Harness startup timed out; stop it before retrying'; }
            }, 60000);
            this.startupTimer.unref();
            return this.snapshot();
        });
    }
    async status(): Promise<Status> {
        if (!this.child || !this.launchUrl || this.state === 'stopping') return this.snapshot();
        if (this.healthCheck) return this.healthCheck;
        const child = this.child;
        const url = this.launchUrl;
        this.healthCheck = (async () => {
            try {
                await probe(url);
                if (this.child === child && this.state !== 'stopping') { this.state = 'running'; this.message = null; }
            } catch {
                if (this.child === child && this.state !== 'stopping') { this.state = 'error'; this.message = 'Harness health check failed'; }
            }
            return this.snapshot();
        })().finally(() => { this.healthCheck = null; });
        return this.healthCheck;
    }
    async launch() {
        const status = await this.status();
        if (!status.online || !this.launchUrl) throw new Error('Harness is not ready');
        return this.launchUrl;
    }
    stop() {
        return this.enqueue(async () => {
            const child = this.child;
            if (!child) { this.state = 'stopped'; this.message = null; return this.snapshot(); }
            this.state = 'stopping'; this.launchUrl = null;
            if (this.startupTimer) clearTimeout(this.startupTimer);
            await new Promise<void>(resolve => {
                const timer = setTimeout(() => { child.off('exit', done); resolve(); }, 6500);
                const done = () => { clearTimeout(timer); resolve(); };
                child.once('exit', done);
                if (child.connected) child.send('shutdown', error => { if (error) done(); });
                else if (!child.kill('SIGTERM')) { child.off('exit', done); done(); }
            });
            if (this.child === child) { this.state = 'error'; this.message = 'Harness did not stop; no unrelated process was terminated'; }
            return this.snapshot();
        });
    }
}
