import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Squitle · Schedule quickly in TimeLine",
  description: "快速、直观的个人时间线排期与 TodoList。",
  applicationName: "Squitle",
  icons: { icon: "/brand/squitle-pixel.png", shortcut: "/brand/squitle-pixel.png", apple: "/brand/squitle-pixel.png" },
};
// viewport-fit=cover exposes safe-area insets to the mobile toolbar and tab bar.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="zh-CN"><body>{children}</body></html>; }
