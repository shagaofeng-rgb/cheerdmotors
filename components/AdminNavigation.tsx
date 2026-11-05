"use client";

import { Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";

export default function AdminNavigation({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <>
    <header className="cw-admin-mobile"><button type="button" className="cw-icon-button" aria-controls="admin-navigation" aria-expanded={open} aria-label={open ? "关闭菜单" : "打开菜单"} onClick={() => setOpen(!open)}>{open ? <X size={19} /> : <Menu size={19} />}</button><strong>{label}</strong></header>
    <aside id="admin-navigation" className="admin-sidebar" data-open={open}>{children}</aside>
  </>;
}
