import type { LucideIcon } from "lucide-react";

type StatTone = "default" | "primary" | "success" | "warning" | "danger";

const TONE_MAP: Record<StatTone, string> = {
  default: "text-(--text-primary)",
  primary: "text-(--accent-hover)",
  success: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  danger: "text-red-600 dark:text-red-400",
};

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon?: LucideIcon;
  tone?: StatTone;
}) {
  return (
    <div className="rf-card p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-secondary text-xs font-medium text-(--text-secondary)">
          {label}
        </span>
        {Icon && (
          <Icon
            className="h-4 w-4 text-(--text-secondary)"
            aria-hidden="true"
          />
        )}
      </div>
      <p
        className={`font-heading tabular-nums mt-2 text-2xl font-bold ${TONE_MAP[tone]}`}
      >
        {value}
      </p>
      {subtext && (
        <p className="font-secondary mt-1 text-xs text-(--text-secondary)">
          {subtext}
        </p>
      )}
    </div>
  );
}
