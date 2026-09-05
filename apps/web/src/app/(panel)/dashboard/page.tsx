"use client";

import Link from "next/link";

import { platformName, statusLabel, statusTone } from "@/lib/content-status";
import { SAMPLE_CONTENTS, SAMPLE_UPCOMING } from "@/lib/sample-data";

export default function DashboardPage() {
    const contents = SAMPLE_CONTENTS;
    const generating = contents.filter((item) => ["GENERATING_COPY", "GENERATING_ASSETS", "RENDERING"].includes(item.status)).length;
    const pendingReview = contents.filter((item) => ["COPY_READY", "REVIEW_REQUIRED"].includes(item.status)).length;
    const steps = [
        { label: "选题库", value: `${contents.length} 条内容`, href: "/topics", done: true },
        { label: "创作", value: `${generating} 个生成中`, href: "/creation", done: generating === 0 },
        { label: "审核", value: `${pendingReview} 个待审`, href: "/review", done: pendingReview === 0 },
        { label: "发布", value: `${SAMPLE_UPCOMING.length} 个已排期`, href: "/publishing", done: false },
    ];

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">OVERVIEW</p>
                    <h1>总览工作台</h1>
                    <p>房源内容从选题到发布的实时状态（空壳 · 示例数据）</p>
                </div>
                <Link className="button" href="/topics">＋ 创建内容</Link>
            </div>

            <div className="stat-grid">
                <div className="stat-card"><small>已发布</small><strong>12</strong><span>累计成功分发</span></div>
                <div className="stat-card"><small>待审核</small><strong>{pendingReview}</strong><span>等待人工确认</span></div>
                <div className="stat-card"><small>生成任务中</small><strong>{generating}</strong><span>LLM/渲染队列</span></div>
                <div className="stat-card"><small>托管账号</small><strong>2</strong><span>小红书/视频号</span></div>
            </div>

            <div className="panel pipeline-panel">
                <div className="panel-title"><h2>内容生产管线</h2></div>
                <div className="flow-steps">
                    {steps.map((step, index) => (
                        <div key={step.label} className="flow-step-wrap">
                            <Link href={step.href} className={"flow-step" + (step.done ? " done" : "")}>
                                <b>{index + 1}</b>
                                <strong>{step.label}</strong>
                                <small>{step.value}</small>
                            </Link>
                            {index < steps.length - 1 ? <i className="flow-line" /> : null}
                        </div>
                    ))}
                </div>
            </div>

            <div className="two-col">
                <div className="panel">
                    <div className="panel-title">
                        <div><h2>近期内容</h2><p>最近创建的选题与生成进度</p></div>
                        <Link className="count-badge" href="/topics">全部 →</Link>
                    </div>
                    <div className="mini-list">
                        {contents.map((item) => (
                            <Link key={item.id} className="mini-row" href="/topics">
                                <span className={"tone-dot " + statusTone(item.status)} />
                                <div className="mini-main">
                                    <strong>{item.title || item.topic}</strong>
                                    <small>{item.platforms.map(platformName).join(" / ")} · {item.updatedAt}</small>
                                </div>
                                <em className={"status-chip " + statusTone(item.status)}>{statusLabel(item.status)}</em>
                            </Link>
                        ))}
                    </div>
                </div>

                <div className="panel">
                    <div className="panel-title">
                        <div><h2>即将发布</h2><p>由 publisher 引擎按计划分发</p></div>
                        <Link className="count-badge" href="/publishing">日历 →</Link>
                    </div>
                    <div className="mini-list">
                        {SAMPLE_UPCOMING.map((item) => (
                            <div key={item.id} className="mini-row">
                                <span className="tone-dot green" />
                                <div className="mini-main">
                                    <strong>{item.title}</strong>
                                    <small>{platformName(item.platform)} · {item.scheduledAt}</small>
                                </div>
                                <em className="status-chip green">待发布</em>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
