"use client";

import { getHallProfile } from "@/lib/ui-config";
import type { CalendarBooking, CalendarRoom } from "./types";

const OPERATING_MINUTES_PER_DAY = 9 * 60;

export function OccupancyAnalytics({
  rooms,
  dayBookings,
  label = "Today’s capacity snapshot",
}: {
  rooms: CalendarRoom[];
  dayBookings: CalendarBooking[];
  label?: string;
}) {
  const activeBookings = dayBookings.filter(
    (b) =>
      b.status === "APPROVED" ||
      b.status === "PENDING" ||
      b.status === "COMPLETED"
  );

  const confirmedCount = activeBookings.filter(
    (b) => b.status === "APPROVED" || b.status === "COMPLETED"
  ).length;
  const pendingCount = activeBookings.filter(
    (b) => b.status === "PENDING"
  ).length;

  const hallMetrics = rooms.map((room) => {
    const roomItems = activeBookings.filter(
      (b) => (b.room?.id || b.roomId) === room.id
    );
    const bookedMinutes = roomItems.reduce((sum, item) => {
      const mins = Math.max(
        0,
        (new Date(item.endAt).getTime() - new Date(item.startAt).getTime()) /
          (1000 * 60)
      );
      return sum + mins;
    }, 0);
    const pct = Math.min(
      100,
      Math.round((bookedMinutes / OPERATING_MINUTES_PER_DAY) * 100)
    );
    return {
      room,
      profile: getHallProfile(room.name, room.code),
      bookedHours: (bookedMinutes / 60).toFixed(1).replace(/\.0$/, ""),
      pct,
      count: roomItems.length,
    };
  });

  const totalBookedPct =
    hallMetrics.length > 0
      ? Math.round(
          hallMetrics.reduce((sum, h) => sum + h.pct, 0) / hallMetrics.length
        )
      : 0;

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const confirmedMinutes = activeBookings
    .filter((b) => b.status === "APPROVED" || b.status === "COMPLETED")
    .reduce(
      (sum, b) =>
        sum +
        Math.max(
          0,
          (new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / 60000
        ),
      0
    );
  const pendingMinutes = activeBookings
    .filter((b) => b.status === "PENDING")
    .reduce(
      (sum, b) =>
        sum +
        Math.max(
          0,
          (new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / 60000
        ),
      0
    );
  const totalCapacityMin =
    Math.max(1, rooms.length) * OPERATING_MINUTES_PER_DAY;
  const confirmedRatio = Math.min(1, confirmedMinutes / totalCapacityMin);
  const pendingRatio = Math.min(
    1 - confirmedRatio,
    pendingMinutes / totalCapacityMin
  );

  const confirmedDash = confirmedRatio * circumference;
  const pendingDash = pendingRatio * circumference;

  return (
    <section className="rf-card space-y-5 p-5" aria-label={label}>
      <div>
        <h2 className="text-sm font-semibold text-(--text-primary)">
          {label}
        </h2>
        <p className="mt-0.5 text-xs text-(--text-secondary)">
          Hall utilization across 9 AM – 6 PM IST
        </p>
      </div>

      <div className="flex items-center gap-4 rounded-lg border border-(--border) bg-(--surface-elevated) p-3.5">
        <div className="relative h-20 w-20 shrink-0">
          <svg
            viewBox="0 0 84 84"
            className="h-20 w-20 -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="42"
              cy="42"
              r={radius}
              fill="none"
              stroke="var(--border)"
              strokeWidth="8"
            />
            {confirmedDash > 0 && (
              <circle
                cx="42"
                cy="42"
                r={radius}
                fill="none"
                stroke="#10B981"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${confirmedDash} ${circumference}`}
                className="transition-all duration-300"
              />
            )}
            {pendingDash > 0 && (
              <circle
                cx="42"
                cy="42"
                r={radius}
                fill="none"
                stroke="#F59E0B"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${pendingDash} ${circumference}`}
                strokeDashoffset={-confirmedDash}
                className="transition-all duration-300"
              />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="tabular-nums text-sm font-semibold text-(--text-primary)">
              {totalBookedPct}%
            </span>
            <span className="text-[10px] text-(--text-secondary)">
              Booked
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-(--text-secondary)">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Confirmed
            </span>
            <span className="tabular-nums font-semibold text-(--text-primary)">
              {confirmedCount}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-(--text-secondary)">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Pending
            </span>
            <span className="tabular-nums font-semibold text-(--text-primary)">
              {pendingCount}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-(--text-secondary)">
              <span className="h-2 w-2 rounded-full bg-slate-400" />
              Open capacity
            </span>
            <span className="tabular-nums font-semibold text-(--text-primary)">
              {Math.max(0, 100 - totalBookedPct)}%
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {hallMetrics.map(({ room, profile, bookedHours, pct, count }) => (
          <div key={room.id} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-(--text-primary)">
                {room.name}
              </span>
              <span className="tabular-nums text-(--text-secondary)">
                {bookedHours}h · {count} slot{count === 1 ? "" : "s"} ({pct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-(--surface-elevated)">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  backgroundColor: profile.accentHex,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
