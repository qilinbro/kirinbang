import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";
import "./admin.css";

export const metadata: Metadata = {
    title: "麒麟帮 · AI 内容运营平台",
    description: "AI 内容生产与多平台运营工作台",
};

export default function RootLayout({ children }: { children: ReactNode }) {
    return <html lang="zh-CN"><body>{children}</body></html>;
}
