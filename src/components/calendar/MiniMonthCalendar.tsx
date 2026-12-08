"use client";

import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { dateKeyLocal, type CalendarBooking } from "./types";

const WEEKDAY_HEADERS = ["S", "M", "T", "W", "T", "F", "S"];

export function MiniMonthCalendar({
  selectedDate,
  todayKey,
  bookingsByDate,
  onSelectDate,
  onChangeMonth,
}: {
  selectedDate: Date;
  todayKey: string;
  bookingsByDate: Record<string, CalendarBooking[]>;
  onSelectDate: (date: Date) => void;
  onChangeMonth: (offset: -1 | 1) => void;
}) {
  const year = selectedDate.getFullYear();
  const month = selectedDate.getMonth();
  const selectedKey = dateKeyLocal(selectedDate);

  const days = useMemo(() => {
    const first = new Date(year, month, 1);
    const last = new Date(year, month + 1, 0);
    const offset = first.getDay();
    const list: Date[] = [];

    for (let i = 0; i < offset; i++) {
      list.push(new Date(year, month, 1 - offset + i));
    }
    for (let d = 1; d <= last.getDate(); d++) {
      list.push(new Date(year, month, d));
    }
    while (list.length % 7 !== 0) {
      const next = list.length - offset - last.getDate() + 1;
      list.push(new Date(year, month + 1, next));
    }
    return list;
  }, [year, month]);

  const monthTitle = selectedDate.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  return (
    <section aria-label="Month navigation calendar" className="rf-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-(--text-primary)">
          {monthTitle}
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeMonth(-1)}
            aria-label="Previous month"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-(--border) text-(--text-secondary) transition hover:bg-(--surface-elevated) hover:text-(--text-primary)"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onChangeMonth(1)}
            aria-label="Next month"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-(--border) text-(--text-secondary) transition hover:bg-(--surface-elevated) hover:text-(--text-primary)"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_HEADERS.map((label, idx) => (
          <div
            key={`${label}-${idx}`}
            className="py-1 text-[11px] font-medium text-(--text-secondary)"
          >
            {label}
          </div>
        ))}

        {days.map((day) => {
          const key = dateKeyLocal(day);
          const inMonth = day.getMonth() === month;
          const isToday = key === todayKey;
          const isSelected = key === selectedKey;
          const dayItems = (bookingsByDate[key] || []).filter(
            (b) => b.status !== "CANCELLED" && b.status !== "REJECTED"
          );
          const hasConfirmed = dayItems.some((b) => b.status === "APPROVED");
          const hasPending = dayItems.some((b) => b.status === "PENDING");

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDate(day)}
              aria-label={`${day.toDateString()}${
                dayItems.length > 0 ? `, ${dayItems.length} bookings` : ""
              }`}
              className={`tabular-nums relative flex h-8 flex-col items-center justify-center rounded-lg text-xs font-medium transition ${
                isSelected
                  ? "bg-(--primary) font-semibold text-white"
                  : isToday
                  ? "border border-(--primary) bg-(--primary-soft) font-semibold text-(--primary)"
                  : inMonth
                  ? "text-(--text-primary) hover:bg-(--surface-elevated)"
                  : "text-(--text-secondary) opacity-50 hover:bg-(--surface-elevated)"
              }`}
            >
              <span>{day.getDate()}</span>
              {dayItems.length > 0 && (
                <span className="mt-0.5 flex items-center gap-0.5">
                  {hasConfirmed && (
                    <span
                      className={`h-1 w-1 rounded-full ${
                        isSelected ? "bg-white" : "bg-emerald-500"
                      }`}
                    />
                  )}
                  {hasPending && (
                    <span
                      className={`h-1 w-1 rounded-full ${
                        isSelected ? "bg-amber-200" : "bg-amber-500"
                      }`}
                    />
                  )}
                  {!hasConfirmed && !hasPending && (
                    <span
                      className={`h-1 w-1 rounded-full ${
                        isSelected ? "bg-white/80" : "bg-slate-400"
                      }`}
                    />
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-(--border) pt-3 text-[11px] text-(--text-secondary)">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Confirmed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          Pending
        </span>
      </div>
    </section>
  );
}
