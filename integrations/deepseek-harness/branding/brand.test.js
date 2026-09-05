import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { apply } from './index.js';

test('host branding changes presentation without removing boot scripts', () => {
    let transform;
    const routes = [];
    apply({ effect: fn => fn(), webServer: { register: route => routes.push(route), tapIndex: fn => { transform = fn; } } });
    const html = transform('<head><title>DeepSeek Harness</title><link rel="icon" href="./favicon.svg"><script>window.__DSH_BOOT__={}</script></head>');
    assert.ok(html.includes('<title>麒麟帮 AI 工作台</title>'));
    assert.ok(html.includes('window.__DSH_BOOT__={}'));
    assert.ok(html.includes('/kirinbang-mark.svg'));
    assert.deepEqual(routes.map(route => route.path), ['/kirinbang-mark.svg']);
});

test('client registers brand slots and attributed return link', () => {
    let plugin;
    const registered = [];
    let tokens;
    const document = { title: 'DeepSeek Harness', querySelector: () => ({}) };
    const context = {
        window: { __ModuleLoader__: { load: entry => { plugin = entry.factory(() => ({ createElement: (tag, props, ...children) => ({ tag, props, children }) })); } } },
        document, MutationObserver: class { observe() {} disconnect() {} },
    };
    vm.runInNewContext(readFileSync(new URL('./client.js', import.meta.url), 'utf8'), context);
    const dispose = [];
    const run = fn => { const value = fn(); if (value?.next) for (const _ of value) {} return value; };
    plugin.apply({ effect: fn => dispose.push(run(fn)), slots: { inject: (_name, fn) => run(fn), register: (options, component) => { registered.push({ options, component }); return () => {}; } }, theme: { overrideTokens: (_source, value) => { tokens = value; return () => {}; } } });
    assert.equal(document.title, '麒麟帮 AI 工作台');
    assert.deepEqual(registered.map(entry => entry.options.name), ['sidebar.brand.mark', 'sidebar.brand.name', 'conversation.hero.brand.mark', 'sidebar.footer.action']);
    assert.equal(registered[3].options.id, 'kirinbang-return');
    const hero = JSON.stringify(registered[2].component({}));
    for (const route of ['/topics', '/personas', '/publishing', '/leads']) assert.ok(hero.includes(route));
    assert.ok(JSON.stringify(registered[3].component({ wide: true })).includes('Powered by DeepSeek Harness'));
    assert.equal(tokens['--dsw-alias-state-business-primary'].light, '#2e6b49');
});
