"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { formatTimeIST, getHallProfile } from "@/lib/ui-config";
import {
  dateKeyIST,
  dateKeyLocal,
  type CalendarBooking,
  type CalendarRoom,
} from "./types";

export function WeeklyActivityStrip({
  rooms,
  bookings,
}: {
  rooms: CalendarRoom[];
  bookings: CalendarBooking[];
}) {
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);

  const days = useMemo(() => {
    const base = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(
        base.getFullYear(),
        base.getMonth(),
        base.getDate() + i
      );
      const key = dateKeyLocal(d);
      const dayItems = bookings.filter(
        (b) =>
          dateKeyIST(b.startAt) === key &&
          b.status !== "CANCELLED" &&
          b.status !== "REJECTED"
      );

      return {
        date: d,
        key,
        weekday: d.toLocaleDateString("en-IN", { weekday: "short" }),
        dayNum: d.getDate(),
        monthShort: d.toLocaleDateString("en-IN", { month: "short" }),
        items: dayItems.sort(
          (a, b) =>
            new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
        ),
        total: dayItems.length,
      };
    });
  }, [bookings]);

  const activeDay = days[selectedDayIndex] || days[0];

  const hallBars = useMemo(() => {
    const weekKeys = new Set(days.map((d) => d.key));
    const activeWeekBookings = bookings.filter(
      (b) =>
        weekKeys.has(dateKeyIST(b.startAt)) &&
        (b.status === "APPROVED" ||
          b.status === "PENDING" ||
          b.status === "COMPLETED")
    );
    const maxHours = 6 * 9;

    return rooms.map((room) => {
      const roomItems = activeWeekBookings.filter(
        (b) => (b.room?.id || b.roomId) === room.id
      );
      const hours = roomItems.reduce(
        (acc, b) =>
          acc +
          Math.max(
            0,
            (new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) /
              3600000
          ),
        0
      );
      const pct = Math.min(100, Math.round((hours / maxHours) * 100));
      return {
        room,
        profile: getHallProfile(room.name, room.code),
        hours: hours.toFixed(1).replace(/\.0$/, ""),
        count: roomItems.length,
        pct,
      };
    });
  }, [bookings, days, rooms]);

  return (
    <section
      aria-label="Weekly schedule and hall activity"
      className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
    >
      <div className="rf-card overflow-hidden p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">
              7-day schedule strip
            </h2>
            <p className="mt-0.5 text-xs text-(--text-secondary)">
              Select a day to inspect active campus hall sessions
            </p>
          </div>
          <Link
            href="/dashboard/schedule"
            className="inline-flex items-center gap-1 text-xs font-medium text-(--primary) hover:underline"
          >
            <span>Full schedule</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-7 gap-2">
          {days.map((day, index) => {
            const selected = index === selectedDayIndex;
            const barHeight = Math.min(100, day.total * 22);

            return (
              <button
                key={day.key}
                type="button"
                onClick={() => setSelectedDayIndex(index)}
                className={`flex flex-col items-center rounded-lg border px-1.5 py-2.5 text-center transition ${
                  selected
                    ? "border-(--primary) bg-(--primary) text-white"
                    : "border-(--border) bg-(--surface-elevated) text-(--text-primary) hover:border-(--border-strong)"
                }`}
              >
                <span
                  className={`text-[11px] font-medium ${
                    selected ? "text-background" : "text-(--text-secondary)"
                  }`}
                >
                  {day.weekday}
                </span>
                <span className="tabular-nums mt-0.5 text-sm font-semibold">
                  {day.dayNum}
                </span>

                <div
                  className={`mt-2 flex h-5 w-1.5 items-end overflow-hidden rounded-full ${
                    selected ? "bg-white/25" : "bg-(--border)"
                  }`}
                  aria-hidden="true"
                >
                  <div
                    className={`w-full rounded-full transition-all duration-200 ${
                      selected ? "bg-white" : "bg-emerald-500"
                    }`}
                    style={{ height: `${barHeight}%` }}
                  />
                </div>

                <span
                  className={`tabular-nums mt-1 text-[10px] font-medium ${
                    selected ? "text-background" : "text-(--text-secondary)"
                  }`}
                >
                  {day.total}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 border-t border-(--border) pt-4">
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-semibold text-(--text-primary)">
              {activeDay.weekday}, {activeDay.dayNum} {activeDay.monthShort}
            </span>
            <span className="tabular-nums text-(--text-secondary)">
              {activeDay.total} session{activeDay.total === 1 ? "" : "s"}
            </span>
          </div>

          {activeDay.items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-(--border) bg-(--surface-elevated) px-4 py-5 text-center text-xs text-(--text-secondary)">
              No scheduled sessions on this day.{" "}
              <Link
                href={`/dashboard/book?date=${activeDay.key}`}
                className="font-medium text-(--primary) hover:underline"
              >
                Book a hall
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {activeDay.items.slice(0, 3).map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-(--border) bg-(--surface-elevated) px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate font-semibold text-(--text-primary)">
                        {b.purpose}
                      </p>
                      {b.isOwnBooking && (
                        <span className="shrink-0 rounded bg-(--primary-soft) px-1.5 py-0.5 text-[10px] font-semibold text-(--primary)">
                          You
                        </span>
                      )}
                    </div>
                    <p className="tabular-nums mt-0.5 text-(--text-secondary)">
                      {b.room?.name || "Hall"} · {formatTimeIST(b.startAt)} –{" "}
                      {formatTimeIST(b.endAt)}
                    </p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              ))}
              {activeDay.items.length > 3 && (
                <Link
                  href="/dashboard/schedule"
                  className="block pt-1 text-center text-xs font-medium text-(--primary) hover:underline"
                >
                  +{activeDay.items.length - 3} more on schedule →
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="rf-card flex flex-col justify-between p-5">
        <div>
          <h2 className="text-sm font-semibold text-(--text-primary)">
            7-day space utilization
          </h2>
          <p className="mt-0.5 text-xs text-(--text-secondary)">
            Scheduled hours across active halls this week
          </p>

          <div className="mt-5 space-y-4">
            {hallBars.map(({ room, profile, hours, count, pct }) => (
              <div key={room.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: profile.accentHex }}
                    />
                    <span className="font-medium text-(--text-primary)">
                      {room.name}
                    </span>
                  </div>
                  <span className="tabular-nums text-(--text-secondary)">
                    {hours}h · {count} booking{count === 1 ? "" : "s"}
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-(--surface-elevated)">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(pct, count > 0 ? 6 : 0)}%`,
                      backgroundColor: profile.accentHex,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 rounded-lg border border-(--border) bg-(--surface-elevated) px-3.5 py-2.5 text-xs text-(--text-secondary)">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Hours: <strong className="text-(--text-primary)">Mon–Sat</strong>{" "}
            · <strong className="text-(--text-primary)">9 AM – 6 PM IST</strong>
          </span>
        </div>
      </div>
    </section>
  );
}
