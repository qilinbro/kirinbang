"use client";

import { useState } from "react";

import { platformName } from "@/lib/content-status";
import { SAMPLE_CONTENTS, SAMPLE_UPCOMING } from "@/lib/sample-data";

const PLATFORM_OPTIONS = [
    { id: "xiaohongshu", label: "小红书" },
    { id: "shipinhao", label: "视频号" },
];

export default function PublishingPage() {
    const readyItems = SAMPLE_CONTENTS.filter((item) => ["APPROVED", "COPY_READY", "SCHEDULED"].includes(item.status));
    const [selected, setSelected] = useState(readyItems[0]?.id || "");
    const [platform, setPlatform] = useState("xiaohongshu");
    const [notice, setNotice] = useState("");

    const selectedItem = readyItems.find((item) => item.id === selected);

    function schedule() {
        if (!selectedItem) return;
        setNotice(`已排期（空壳演示）：${selectedItem.title.slice(0, 20)}… · ${platformName(platform)} · API 接入后写入发布计划并由 publisher 分发`);
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">PIPELINE · STEP 4</p>
                    <h1>定时发布</h1>
                    <p>审核通过的内容安排发布时间，到期由 publisher 引擎自动分发</p>
                </div>
                <span className="count-badge">{SAMPLE_UPCOMING.length} 个待发布 · 示例</span>
            </div>

            {notice ? <div className="notice page-error">{notice}</div> : null}

            <div className="panel schedule-form">
                <div className="panel-title"><div><h2>新建排期</h2><p>来源：已通过审核 / 文案就绪的内容（示例）</p></div></div>
                <div className="schedule-controls">
                    <select className="account-select" value={selected} onChange={(event) => setSelected(event.target.value)}>
                        {readyItems.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                    </select>
                    <select className="account-select" value={platform} onChange={(event) => setPlatform(event.target.value)}>
                        {PLATFORM_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                    <input className="account-select" type="datetime-local" defaultValue={new Date(Date.now() + 3600000).toISOString().slice(0, 16)} />
                    <button className="button" onClick={schedule}>□ 加入发布计划</button>
                </div>
            </div>

            <div className="panel">
                <div className="panel-title"><div><h2>发布计划</h2><p>即将执行的分发任务（示例数据）</p></div></div>
                <div className="timeline">
                    {SAMPLE_UPCOMING.map((item) => (
                        <div key={item.id} className="timeline-row">
                            <time>{item.scheduledAt}</time>
                            <i className="tone-dot green" />
                            <div className="mini-main">
                                <strong>{item.title}</strong>
                                <small>{platformName(item.platform)} · 待发布</small>
                            </div>
                            <em className="status-chip green">待发布</em>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
