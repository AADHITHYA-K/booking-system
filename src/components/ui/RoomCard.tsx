import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MapPin, Users } from "lucide-react";
import { getHallProfile } from "@/lib/ui-config";
import type { ReactNode } from "react";

export type RoomCardData = {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  capacity: number;
  location?: string | null;
  isActive?: boolean;
};

export function RoomCard({
  room,
  availabilityLabel,
  availabilityTone = "success",
  selected = false,
  onSelect,
  onViewDetails,
  bookHref,
  footerSlot,
}: {
  room: RoomCardData;
  availabilityLabel?: string;
  availabilityTone?: "success" | "warning" | "danger";
  selected?: boolean;
  onSelect?: () => void;
  onViewDetails?: () => void;
  bookHref?: string;
  footerSlot?: ReactNode;
}) {
  const profile = getHallProfile(room.name, room.code);

  const badgeToneClass =
    availabilityTone === "danger"
      ? "rf-badge-rejected"
      : availabilityTone === "warning"
      ? "rf-badge-pending"
      : "rf-badge-approved";

  return (
    <article
      className={`rf-card rf-card-hover flex flex-col overflow-hidden ${
        selected ? "ring-2 ring-(--primary)" : ""
      }`}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
        <Image
          src={profile.image}
          alt={`${room.name} interior view`}
          fill
          unoptimized
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4">
          <div className="min-w-0">
            <span className="inline-block rounded bg-slate-950/60 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-200">
              {room.code}
            </span>
            <h3 className="mt-1 truncate text-base font-semibold text-white">
              {room.name}
            </h3>
          </div>
          <span className="tabular-nums inline-flex shrink-0 items-center gap-1 rounded-md bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-900">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {room.capacity}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-xs text-(--text-secondary)">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {room.location || profile.floor}
          </span>
          {availabilityLabel && (
            <span className={`rf-badge ${badgeToneClass}`}>
              {availabilityLabel}
            </span>
          )}
        </div>

        <p className="mt-3 line-clamp-2 text-sm text-(--text-primary)">
          {room.description || profile.tagline}
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {profile.amenities.slice(0, 4).map((amenity) => (
            <span
              key={amenity}
              className="rounded-md border border-(--border) bg-(--surface-elevated) px-2 py-0.5 text-[11px] font-medium text-(--text-secondary)"
            >
              {amenity}
            </span>
          ))}
        </div>

        {footerSlot ? (
          <div className="mt-auto pt-5">{footerSlot}</div>
        ) : (
          <div className="mt-auto flex items-center gap-2 pt-5">
            {onSelect ? (
              <button
                type="button"
                onClick={onSelect}
                className={`rf-btn flex-1 ${
                  selected ? "rf-btn-primary" : "rf-btn-secondary"
                }`}
              >
                {selected ? "Selected" : "Select hall"}
              </button>
            ) : (
              <Link
                href={bookHref || `/dashboard/book?roomId=${room.id}`}
                className="rf-btn rf-btn-primary flex-1"
              >
                <span>Book space</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}

            {onViewDetails && (
              <button
                type="button"
                onClick={onViewDetails}
                className="rf-btn rf-btn-secondary"
              >
                Details
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
