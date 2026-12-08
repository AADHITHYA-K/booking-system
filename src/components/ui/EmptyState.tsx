import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-(--border) bg-(--surface-elevated) text-(--text-secondary)">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-(--text-primary)">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-(--text-secondary)">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
