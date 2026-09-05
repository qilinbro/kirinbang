window.__ModuleLoader__.load({
    id: '@kirinbang/harness-brand',
    factory: require => {
        const { createElement: h } = require('react');
        const sections = [
            ['/topics', '内容策划', '选题与文案', 'content'],
            ['/personas', '数字人脚本', '人物与口播', 'persona'],
            ['/publishing', '发布运营', '排期与分发', 'publish'],
            ['/leads', '客户跟进', '线索与转化', 'leads'],
        ];
        function Mark({ size = 30 }) { return h('img', { src: '/kirinbang-mark.svg', alt: '', width: size, height: size, className: 'kb-mark' }); }
        function Name() { return h('span', { className: 'kb-wordmark' }, h('strong', null, '麒麟帮'), h('small', null, 'AI 工作台')); }
        function Hero() {
            return h('section', { className: 'kb-hero', 'aria-label': '麒麟帮 AI 工作台' },
                h('div', { className: 'kb-hero-brand' }, h(Mark, { size: 42 }), h('div', null, h('h1', null, '麒麟帮 AI 工作台'), h('p', null, '内容生产 · 多平台分发 · 客户转化'))),
                h('nav', { className: 'kb-business', 'aria-label': '麒麟帮业务' }, ...sections.map(([href, name, detail, tone]) => h('a', { key: href, href: `${window.__KIRINBANG_CONSOLE__ || 'http://localhost:3000'}${href}`, target: '_top', 'data-tone': tone }, h('strong', null, name), h('small', null, detail)))),
            );
        }
        function Footer({ wide }) {
            return h('div', { className: 'kb-footer' }, h('a', { href: window.__KIRINBANG_CONSOLE__ || 'http://localhost:3000', target: '_top', title: '返回麒麟帮控制台' }, wide ? '返回控制台' : '麒'), wide && h('small', null, 'Powered by DeepSeek Harness'));
        }
        return {
            inject: ['slots', 'theme'],
            apply(ctx) {
                ctx.effect(() => {
                    const updateTitle = () => {
                        const title = document.title.replace(/DeepSeek Harness$/, '麒麟帮 AI 工作台');
                        if (title !== document.title) document.title = title;
                    };
                    const observer = new MutationObserver(updateTitle);
                    observer.observe(document.querySelector('title'), { childList: true, subtree: true, characterData: true });
                    updateTitle();
                    return () => observer.disconnect();
                });
                ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.inject('sidebar.brand.name', function* () {
                    yield ctx.slots.register({ name: 'sidebar.brand.mark' }, Mark);
                    yield ctx.slots.register({ name: 'sidebar.brand.name' }, Name);
                }));
                ctx.slots.inject('conversation.hero.brand.mark', () => ctx.slots.register({ name: 'conversation.hero.brand.mark' }, Hero));
                ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({ name: 'sidebar.footer.action', id: 'kirinbang-return' }, Footer));
                ctx.effect(() => ctx.theme.overrideTokens('kirinbang', {
                    '--dsw-alias-brand-primary': { light: '#2e6b49', dark: '#8bc9a1' },
                    '--dsw-alias-state-business-primary': { light: '#2e6b49', dark: '#8bc9a1' },
                    '--dsw-alias-state-business-tertiary': { light: '#edf5ef', dark: '#253b2e' },
                    '--dsw-alias-bg-base': { light: '#ffffff', dark: '#191d1b' },
                    '--dsw-alias-bg-module-platform': { light: '#f3f6f4', dark: '#252b27' },
                }));
            },
        };
    },
});
