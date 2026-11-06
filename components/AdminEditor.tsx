import { Plus } from "lucide-react";
import type { ReactNode } from "react";

export default function AdminEditor({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="admin-panel admin-editor" open={open}>
      <summary><Plus size={17} aria-hidden />{title}</summary>
      {children}
    </details>
  );
}
