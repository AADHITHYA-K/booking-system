export type BookingStatusKey =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "COMPLETED";

export type StatusPresentation = {
  label: string;
  badgeClass: string;
  dotClass: string;
  blockClass: string;
  icon: "clock" | "check" | "x" | "minus" | "flag";
};

export const STATUS_CONFIG: Record<string, StatusPresentation> = {
  PENDING: {
    label: "Awaiting approval",
    badgeClass: "rf-badge-pending",
    dotClass: "bg-amber-500 dark:bg-amber-400",
    blockClass:
      "border-amber-500/30 bg-amber-50 text-amber-900 dark:border-amber-400/35 dark:bg-amber-950/60 dark:text-amber-200",
    icon: "clock",
  },
  APPROVED: {
    label: "Confirmed",
    badgeClass: "rf-badge-approved",
    dotClass: "bg-emerald-500 dark:bg-emerald-400",
    blockClass:
      "border-emerald-500/30 bg-emerald-50 text-emerald-900 dark:border-emerald-400/35 dark:bg-emerald-950/60 dark:text-emerald-200",
    icon: "check",
  },
  REJECTED: {
    label: "Not approved",
    badgeClass: "rf-badge-rejected",
    dotClass: "bg-red-500 dark:bg-red-400",
    blockClass:
      "border-red-500/30 bg-red-50 text-red-900 dark:border-red-400/35 dark:bg-red-950/60 dark:text-red-200",
    icon: "x",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass: "rf-badge-cancelled",
    dotClass: "bg-slate-400",
    blockClass:
      "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
    icon: "minus",
  },
  COMPLETED: {
    label: "Completed",
    badgeClass: "rf-badge-completed",
    dotClass: "bg-slate-500 dark:bg-slate-400",
    blockClass:
      "border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200",
    icon: "flag",
  },
};

export function getStatusPresentation(status?: string): StatusPresentation {
  const key = (status || "").toUpperCase();
  return (
    STATUS_CONFIG[key] || {
      label: status || "Unknown",
      badgeClass: "rf-badge-cancelled",
      dotClass: "bg-slate-400",
      blockClass:
        "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
      icon: "minus",
    }
  );
}

export type HallVisualProfile = {
  displayName: string;
  tagline: string;
  bestFor: string;
  amenities: string[];
  floor: string;
  image: string;
  accentHex: string;
  tagClass: string;
  blockClass: string;
};

export function getHallProfile(
  name?: string,
  code?: string,
): HallVisualProfile {
  const normalized = `${name || ""} ${code || ""}`.toLowerCase();

  if (normalized.includes("newton")) {
    return {
      displayName: name || "Newton Hall",
      tagline:
        "Flagship showcase auditorium for product demos, hackathons, and campus workshops.",
      bestFor: "Large seminars, product demos, hackathons",
      amenities: [
        "Projector",
        "Stage",
        "AC",
        "Wi-Fi",
        "Audio PA",
        "Accessibility",
      ],
      floor: "Ground Floor · Block A",
      image: "/images/rooms/newton-hall.svg",
      accentHex: "var(--primary)",
      tagClass: "bg-(--primary-soft) text-(--primary) border-(--border)",
      blockClass:
        "border-l-3 border-l-(--primary) bg-(--surface-elevated) text-(--text-primary)",
    };
  }

  if (normalized.includes("meeting")) {
    return {
      displayName: name || "Meeting Hall",
      tagline:
        "Focused executive conference room built for mentor reviews and project standups.",
      bestFor: "Mentor reviews, team standups, executive briefings",
      amenities: ["Smart Display", "AC", "Wi-Fi", "Video Conferencing"],
      floor: "First Floor · Incubation Wing",
      image: "/images/rooms/meeting-hall.svg",
      accentHex: "var(--accent)",
      tagClass:
        "bg-(--accent-soft) text-(--text-primary) border-(--accent-border)",
      blockClass:
        "border-l-3 border-l-(--accent) bg-(--accent-soft) text-(--text-primary)",
    };
  }

  if (normalized.includes("forum") || normalized.includes("common")) {
    return {
      displayName: name || "Common Forum",
      tagline:
        "Modular collaborative forum ideal for startup cohorts, panels, and ideation sprints.",
      bestFor: "Cohort meetups, design sprints, panel talks",
      amenities: ["Modular Seating", "AC", "Wi-Fi"],
      floor: "Ground Floor · Central Atrium",
      image: "/images/rooms/common-forum.svg",
      accentHex: "var(--primary)",
      tagClass: "bg-(--primary-soft) text-(--primary) border-(--border)",
      blockClass:
        "border-l-3 border-l-(--primary) bg-(--surface-elevated) text-(--text-primary)",
    };
  }

  return {
    displayName: name || "Incubation Space",
    tagline:
      "Institutional collaboration space at the Sri Sairam Incubation Centre.",
    bestFor: "Meetings, workshops, and team reviews",
    amenities: ["Projector", "AC", "Wi-Fi"],
    floor: "Incubation Centre",
    image: "/images/rooms/meeting-hall.svg",
    accentHex: "var(--primary)",
    tagClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    blockClass:
      "border-l-3 border-l-(--primary) bg-(--surface-elevated) text-(--text-primary)",
  };
}

export function formatTimeIST(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function formatDateShortIST(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function formatDateLongIST(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
}
