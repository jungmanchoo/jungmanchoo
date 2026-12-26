import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { ApiProvider } from "@/api/api-provider";
import { AwayMark } from "@/features/shell/away";
import { SiteShell } from "@/features/shell/site-shell";
import "./globals.css";

export const metadata: Metadata = { title: "Take a Look", description: "사기 전에 내 몸에 입혀 볼 수 있는 패션 플랫폼" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Fredoka:wght@700&family=Nanum+Pen+Script&family=Song+Myung&family=Noto+Sans+KR:wght@400;500;700;900&display=swap" />
      </head>
      <body><AwayMark /><ApiProvider><SiteShell>{children}</SiteShell></ApiProvider></body>
    </html>
  );
}
