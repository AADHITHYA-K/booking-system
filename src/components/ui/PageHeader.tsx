import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  badge,
  actions,
}: {
  title: string;
  description?: string;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="rf-page-header border-b border-(--border) pb-5">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-heading text-xl font-bold tracking-tight text-(--text-primary) sm:text-2xl">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="font-secondary text-sm text-(--text-secondary)">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5">{actions}</div>
      )}
    </header>
  );
}
