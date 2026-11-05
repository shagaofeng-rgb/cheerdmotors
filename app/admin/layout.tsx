import type { Metadata } from "next";
import "../inner-pages.css";

export const metadata: Metadata = {
  title: "COWIN 后台管理",
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="cw-admin" lang="zh-CN">{children}</div>;
}
