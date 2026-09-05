/** 空壳模式示例数据（卖房场景）——后端 API 接入后由真实数据替换（见 docs/ui.md） */

export type SampleContent = {
    id: string;
    topic: string;
    title: string;
    body: string;
    status: string;
    platforms: string[];
    updatedAt: string;
    hashtags: string[];
    jobError?: string;
};

export const SAMPLE_CONTENTS: SampleContent[] = [
    {
        id: "demo-1",
        topic: "XX小区南北通透三居室，突出采光和学区，目标客户为首次置业家庭",
        title: "白天不用开灯的三居室，XX小区实拍",
        body: "看房看了三个月，这套是真心动：南北通透的户型，客厅下午的采光能铺满整面地板；楼下就是XX小学，步行8分钟到地铁。首付预算内的姐妹可以冲……（示例文案，后端接入后由 LLM 真实生成）",
        status: "COPY_READY",
        platforms: ["xiaohongshu", "shipinhao"],
        updatedAt: "2026-09-05 10:24",
        hashtags: ["买房", "三居室", "学区房", "首次置业"],
    },
    {
        id: "demo-2",
        topic: "房贷利率下调，月供到底少多少（附计算表）",
        title: "利率降了 0.25%，30 年月供省出一部手机",
        body: "以 100 万贷款、30 年等额本息计算：利率每下调 0.25%，月供约减少 150 元，总利息省 5 万+。附完整计算表……（示例文案）",
        status: "APPROVED",
        platforms: ["shipinhao"],
        updatedAt: "2026-09-05 09:12",
        hashtags: ["房贷", "利率", "买房干货"],
    },
    {
        id: "demo-3",
        topic: "第一次买房避坑：样板间里的 5 个障眼法",
        title: "样板间的 5 个「障眼法」，第一次买房一定要知道",
        body: "家具都是缩小版、镜面放大空间、灯光常亮掩盖采光……样板间看完，记住这 5 点再决定……（示例文案）",
        status: "GENERATING_COPY",
        platforms: ["xiaohongshu"],
        updatedAt: "2026-09-05 10:31",
        hashtags: [],
    },
    {
        id: "demo-4",
        topic: "老破小改造前后对比：30万装出新房子",
        title: "30 万爆改 88 年老破小（改造前后对比）",
        body: "（示例文案）",
        status: "SCHEDULED",
        platforms: ["shipinhao"],
        updatedAt: "2026-09-04 19:40",
        hashtags: ["老破小改造", "装修"],
    },
];

export const SAMPLE_UPCOMING = [
    { id: "sch-1", platform: "xiaohongshu", scheduledAt: "09-05 12:30", title: "学区房盘点图文（上、下篇）", status: "PENDING" },
    { id: "sch-2", platform: "shipinhao", scheduledAt: "09-05 19:00", title: "房贷利率解读口播", status: "PENDING" },
    { id: "sch-3", platform: "shipinhao", scheduledAt: "09-06 19:00", title: "三居室带看实拍 Vlog", status: "PENDING" },
];

export const SAMPLE_TOPIC_POOL = [
    "公积金新政落地，买房人最该关心的 3 件事",
    "一周通勤圈学区房盘点：预算 150 万怎么选",
    "首付 30 万，在本市能买哪里",
    "XX 小区南北通透三居室实拍",
    "房贷利率降到 X%，月供到底少多少",
    "老破小改造前后对比",
];
