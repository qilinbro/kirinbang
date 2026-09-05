"use client";

import Link from "next/link";
import { useState } from "react";

import { platformName, statusLabel } from "@/lib/content-status";
import { SAMPLE_CONTENTS } from "@/lib/sample-data";

export default function ReviewPage() {
    const [notice, setNotice] = useState("");
    const items = SAMPLE_CONTENTS.filter((item) => ["COPY_READY", "REVIEW_REQUIRED"].includes(item.status));

    function review(title: string, action: "approve" | "reject") {
        setNotice(`「${title.slice(0, 20)}…」${action === "approve" ? "已通过（空壳演示）· API 接入后状态流转为 APPROVED" : "已驳回（空壳演示）· API 接入后回到草稿并记录原因"}`);
    }

    return (
        <div className="page-content">
            <div className="page-heading">
                <div>
                    <p className="kicker">PIPELINE · STEP 3</p>
                    <h1>内容审核</h1>
                    <p>确认文案口径与房源信息后放行 · 合规红线：不得承诺升值/回报</p>
                </div>
                <span className="count-badge">{items.length} 条待审 · 示例</span>
            </div>

            {notice ? <div className="notice page-error">{notice}</div> : null}

            {items.length === 0 ? (
                <div className="panel">
                    <div className="empty-state">
                        <strong>暂无待审核内容</strong>
                        <span>选题生成文案后会自动进入这里</span>
                        <Link className="button" href="/topics">去选题库</Link>
                    </div>
                </div>
            ) : (
                <div className="review-list">
                    {items.map((item) => (
                        <article key={item.id} className="panel review-card">
                            <div className="review-head">
                                <strong>{item.title}</strong>
                                <small>{item.platforms.map(platformName).join(" / ")} · {item.updatedAt} · {statusLabel(item.status)}</small>
                            </div>
                            <p className="result-body">{item.body}</p>
                            {item.hashtags.length ? <div className="hashtag-row">{item.hashtags.map((tag) => <span key={tag} className="hashtag">#{tag}</span>)}</div> : null}
                            <p className="topic-excerpt">选题：{item.topic}</p>
                            <div className="review-actions">
                                <button className="button" onClick={() => review(item.title, "approve")}>✓ 通过，进入排期</button>
                                <button className="button danger" onClick={() => review(item.title, "reject")}>✗ 驳回修改</button>
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </div>
    );
}
