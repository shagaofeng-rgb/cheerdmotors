import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import SiteNav from "@/components/SiteNav";
import "@/app/inner-pages.css";

export default function InnerPage({ children, active, footer }: { children: ReactNode; active?: string; footer?: ReactNode }) {
  return (
    <div className="cw-inner">
      <SiteNav inner active={active} />
      {children}
      {footer ?? <footer className="cw-footer"><div className="cw-wrap">
        <div><Link className="brand" href="/">COWIN</Link><p>Electric mobility.</p></div>
        <nav aria-label="Footer"><Link href="/contact">Support</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav>
        <small>© 2026 COWIN</small>
      </div></footer>}
    </div>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return <nav className="cw-crumb" aria-label="Breadcrumb"><Link href="/">COWIN</Link>{items.map(({ label, href }, index) => <span key={`${index}-${label}`}><ChevronRight size={13} aria-hidden="true" />{href ? <Link href={href}>{label}</Link> : <span aria-current="page">{label}</span>}</span>)}</nav>;
}

export function PageIntro({ label, title, children }: { label: string; title: string; children?: ReactNode }) {
  return <header className="cw-intro"><p className="cw-kicker">{label}</p><h1>{title}</h1>{children}</header>;
}
