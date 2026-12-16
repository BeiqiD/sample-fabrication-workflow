import type { ReactNode } from "react";

export function EmptyState({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return <div className="empty-state">
    <h2>{title}</h2>
    <p>{children}</p>
    {actions && <div className="empty-state-actions">{actions}</div>}
  </div>;
}
