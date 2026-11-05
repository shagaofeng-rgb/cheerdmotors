import { Plus } from "lucide-react";
import type { ReactNode } from "react";

export default function AdminEditor({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="admin-panel admin-editor">
      <summary><Plus size={17} aria-hidden />{title}</summary>
      {children}
    </details>
  );
}
