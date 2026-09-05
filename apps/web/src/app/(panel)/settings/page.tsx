"use client";

export default function SettingsPage() {
    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">SYSTEM</p>
                    <h1>设置</h1>
                    <p>服务与生成后端状态（空壳 · 待接 API 后显示实时状态）</p>
                </div>
            </div>

            <div className="two-col">
                <div className="panel">
                    <div className="panel-title"><div><h2>管理端服务</h2><p>apps/web（Next.js + PostgreSQL + Redis）</p></div></div>
                    <div className="status-strip">
                        <div><strong>● 运行正常（示例）</strong><small>app: ok · postgres: ok · redis: ok</small></div>
                        <span className="status-route">:3000</span>
                    </div>
                </div>
                <div className="panel">
                    <div className="panel-title"><div><h2>发布引擎</h2><p>services/publisher（小红书 / 视频号托管发布）</p></div></div>
                    <div className="status-strip">
                        <div><strong>● 在线（示例）</strong><small>离线时发布与账号托管不可用</small></div>
                        <span className="status-route">:8600</span>
                    </div>
                </div>
            </div>

            <div className="panel">
                <div className="panel-title"><div><h2>生成渠道</h2><p>创作工作台「配置」页维护 · 当前为无限画布（规划切换 ComfyUI）</p></div></div>
                <div className="channel-summary">
                    <div><b>runapi</b><span>GPT 文案（gpt-5.5/5.6）+ 生图（gpt-image-2）· 已配置</span></div>
                    <div><b>智谱</b><span>免费视觉 glm-4v-flash（房源图分析）· 已配置</span></div>
                    <div><b>即梦 · 方舟</b><span>Seedream 生图 · 待账号开通</span></div>
                    <div><b>即梦 Seedance</b><span>视频 2.0 / 1.0 Pro（本地网关 :8610）· 待账号开通</span></div>
                    <div><b>ComfyUI</b><span>规划中：节点式生图/视频工作流，替换无限画布作为创作工作台</span></div>
                </div>
            </div>
        </div>
    );
}
