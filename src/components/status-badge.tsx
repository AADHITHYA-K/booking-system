import { Check, Clock, Flag, Minus, X } from "lucide-react";
import { getStatusPresentation } from "@/lib/ui-config";

function StatusIcon({
  icon,
}: {
  icon: "clock" | "check" | "x" | "minus" | "flag";
}) {
  const cls = "h-3 w-3 shrink-0";
  switch (icon) {
    case "check":
      return <Check className={cls} strokeWidth={2.25} aria-hidden="true" />;
    case "x":
      return <X className={cls} strokeWidth={2.25} aria-hidden="true" />;
    case "clock":
      return <Clock className={cls} strokeWidth={2.25} aria-hidden="true" />;
    case "flag":
      return <Flag className={cls} strokeWidth={2.25} aria-hidden="true" />;
    default:
      return <Minus className={cls} strokeWidth={2.25} aria-hidden="true" />;
  }
}

export function StatusBadge({ status }: { status?: string }) {
  const presentation = getStatusPresentation(status);

  return (
    <span className={`rf-badge ${presentation.badgeClass}`}>
      <StatusIcon icon={presentation.icon} />
      <span>{presentation.label}</span>
    </span>
  );
}
