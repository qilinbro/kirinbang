import { readFileSync } from 'node:fs';

export const inject = ['webServer'];
export function apply(ctx) {
    const consoleOrigin = new URL(process.env.KIRINBANG_CONSOLE_ORIGIN || 'http://localhost:3000').origin;
    const configScript = `<script>window.__KIRINBANG_CONSOLE__=${JSON.stringify(consoleOrigin).replaceAll('<', '\\u003c')};</script>`;
    const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
    const mark = readFileSync(new URL('./mark.svg', import.meta.url));
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: '/kirinbang-mark.svg', handler: (_req, res) => {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-cache' });
        res.end(mark);
    } }));
    ctx.effect(() => ctx.webServer.tapIndex(html => html
        .replace('<title>DeepSeek Harness</title>', '<title>麒麟帮 AI 工作台</title>')
        .replace('href="./favicon.svg"', 'href="/kirinbang-mark.svg"')
        .replace('<link rel="manifest" href="./manifest.webmanifest" />', '')
        .replace('</head>', `${configScript}<style data-kirinbang-brand>${css}</style></head>`)));
}
