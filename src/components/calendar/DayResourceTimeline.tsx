"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { StatusBadge } from "@/components/status-badge";
import { getISTParts } from "@/lib/booking-policy";
import {
  formatTimeIST,
  getHallProfile,
  getStatusPresentation,
} from "@/lib/ui-config";
import {
  getMinutesIST,
  type CalendarBooking,
  type CalendarRoom,
} from "./types";

const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17];
const DAY_START_MIN = 9 * 60;
const DAY_END_MIN = 18 * 60;
const DAY_TOTAL_MIN = DAY_END_MIN - DAY_START_MIN;

function getNowMinutesIST(): number {
  const p = getISTParts(new Date());
  return p.hour * 60 + p.minute;
}

export function DayResourceTimeline({
  rooms,
  dayBookings,
  isToday,
  selectedDateKey,
  mobileRoomId,
  onSelectMobileRoom,
  onSelectBooking,
}: {
  rooms: CalendarRoom[];
  dayBookings: CalendarBooking[];
  isToday: boolean;
  selectedDateKey?: string;
  mobileRoomId: string;
  onSelectMobileRoom: (roomId: string) => void;
  onSelectBooking: (booking: CalendarBooking) => void;
}) {
  const [nowMinutes, setNowMinutes] = useState(getNowMinutesIST);

  useEffect(() => {
    if (!isToday) return;
    const timer = setInterval(() => {
      setNowMinutes(getNowMinutesIST());
    }, 60_000);
    return () => clearInterval(timer);
  }, [isToday]);

  const showNowLine =
    isToday && nowMinutes >= DAY_START_MIN && nowMinutes <= DAY_END_MIN;
  const nowPercent = ((nowMinutes - DAY_START_MIN) / DAY_TOTAL_MIN) * 100;

  // Visualize only confirmed (APPROVED) events on the Space / Resource timeline
  const confirmedDayBookings = useMemo(
    () => dayBookings.filter((b) => b.status === "APPROVED"),
    [dayBookings]
  );

  const mobileDayBookings = confirmedDayBookings.filter(
    (b) => mobileRoomId === "ALL" || (b.room?.id || b.roomId) === mobileRoomId
  );

  return (
    <>
      <div className="rf-card hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <div className="min-w-195 p-5">
            <div className="grid grid-cols-[185px_1fr] items-end border-b border-(--border) pb-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-(--text-secondary)">
                  Space / Resource
                </span>
              </div>
              <div className="tabular-nums relative grid grid-cols-9 text-xs font-medium text-(--text-secondary)">
                {HOURS.map((h) => (
                  <div key={h} className="pl-1.5">
                    {h > 12 ? `${h - 12} PM` : h === 12 ? "12 PM" : `${h} AM`}
                  </div>
                ))}
              </div>
            </div>

            <div className="relative divide-y divide-(--border)">
              {rooms.map((room) => {
                const profile = getHallProfile(room.name, room.code);
                const rowBookings = confirmedDayBookings.filter(
                  (b) => (b.room?.id || b.roomId) === room.id
                );

                return (
                  <div
                    key={room.id}
                    className="grid grid-cols-[185px_1fr] items-center py-4"
                  >
                    <div className="pr-4">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: profile.accentHex }}
                        />
                        <Link
                          href={
                            selectedDateKey
                              ? `/dashboard/book?roomId=${room.id}&date=${selectedDateKey}`
                              : `/dashboard/book?roomId=${room.id}`
                          }
                          className="truncate text-sm font-semibold text-(--text-primary) transition hover:text-(--primary)"
                        >
                          {room.name}
                        </Link>
                      </div>
                      <p className="tabular-nums pl-4.5 text-xs text-(--text-secondary)">
                        {room.capacity ?? "—"} seats
                      </p>
                    </div>

                    <div className="relative h-20 rounded-lg border border-(--border) bg-(--surface-elevated)">
                      <div className="absolute inset-0 grid grid-cols-9 divide-x divide-(--border)">
                        {HOURS.map((h) => {
                          const startParam = `${String(h).padStart(2, "0")}:00`;
                          const bookingHref = selectedDateKey
                            ? `/dashboard/book?roomId=${room.id}&date=${selectedDateKey}&start=${encodeURIComponent(startParam)}`
                            : `/dashboard/book?roomId=${room.id}&start=${encodeURIComponent(startParam)}`;
                          return (
                            <Link
                              key={h}
                              href={bookingHref}
                              title={`Available slot in ${room.name} at ${
                                h > 12
                                  ? `${h - 12} PM`
                                  : h === 12
                                  ? "12 PM"
                                  : `${h} AM`
                              } — click to book`}
                              className="block h-full transition-colors hover:bg-(--primary-soft)"
                            />
                          );
                        })}
                      </div>

                      {showNowLine && (
                        <div
                          className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-red-500"
                          style={{ left: `${nowPercent}%` }}
                          title="Current time (IST)"
                        >
                          <span className="absolute -left-1 -top-1.5 h-2.5 w-2.5 rounded-full bg-red-500" />
                        </div>
                      )}

                      {rowBookings.map((booking) => {
                        const startMin = Math.max(
                          DAY_START_MIN,
                          getMinutesIST(booking.startAt)
                        );
                        const endMin = Math.min(
                          DAY_END_MIN,
                          getMinutesIST(booking.endAt)
                        );
                        if (endMin <= startMin) return null;

                        const leftPct =
                          ((startMin - DAY_START_MIN) / DAY_TOTAL_MIN) * 100;
                        const widthPct =
                          ((endMin - startMin) / DAY_TOTAL_MIN) * 100;

                        const statusMeta = getStatusPresentation(booking.status);

                        return (
                          <button
                            key={booking.id}
                            type="button"
                            onClick={() => onSelectBooking(booking)}
                            title={`${booking.purpose} · ${statusMeta.label} · ${formatTimeIST(
                              booking.startAt
                            )}–${formatTimeIST(booking.endAt)}`}
                            style={{
                              left: `${leftPct}%`,
                              width: `${Math.max(widthPct, 7)}%`,
                            }}
                            className={`absolute bottom-2 top-2 z-10 flex flex-col justify-between overflow-hidden rounded-lg border px-2.5 py-1.5 text-left transition-shadow duration-150 hover:z-20 hover:shadow-md ${
                              booking.isOwnBooking
                                ? "border-(--primary) ring-1 ring-(--primary)/30"
                                : "border-(--border)"
                            } ${profile.blockClass}`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="truncate text-xs font-semibold">
                                {booking.purpose}
                              </span>
                              <div className="flex shrink-0 items-center gap-1">
                                {booking.isOwnBooking && (
                                  <span className="rounded bg-(--surface) px-1 py-0.5 text-[9px] font-bold uppercase text-(--primary)">
                                    You
                                  </span>
                                )}
                                <span
                                  className={`h-2 w-2 rounded-full ${statusMeta.dotClass}`}
                                  title={statusMeta.label}
                                />
                              </div>
                            </div>
                            <div className="tabular-nums flex items-center justify-between gap-1 text-[10px] opacity-85">
                              <span className="truncate">
                                {formatTimeIST(booking.startAt)}–
                                {formatTimeIST(booking.endAt)}
                              </span>
                              <span className="hidden shrink-0 xl:inline">
                                {booking.attendees}p
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile vertical daily schedule */}
      <div className="space-y-4 md:hidden">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => onSelectMobileRoom("ALL")}
            className={`min-h-9 shrink-0 rounded-lg border px-3 text-xs font-medium ${
              mobileRoomId === "ALL"
                ? "border-(--primary) bg-(--primary) text-white"
                : "border-(--border) bg-(--surface) text-(--text-secondary)"
            }`}
          >
            All halls
          </button>
          {rooms.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectMobileRoom(r.id)}
              className={`min-h-9 shrink-0 rounded-lg border px-3 text-xs font-medium ${
                mobileRoomId === r.id
                  ? "border-(--primary) bg-(--primary) text-white"
                  : "border-(--border) bg-(--surface) text-(--text-secondary)"
              }`}
            >
              {r.name}
            </button>
          ))}
        </div>

        {mobileDayBookings.length === 0 ? (
          <div className="rf-card p-8 text-center text-sm text-(--text-secondary)">
            No bookings scheduled for this day.
          </div>
        ) : (
          <div className="space-y-3">
            {mobileDayBookings.map((booking) => (
              <button
                key={booking.id}
                type="button"
                onClick={() => onSelectBooking(booking)}
                className="rf-card flex w-full items-center justify-between gap-3 p-4 text-left"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-semibold text-(--text-primary)">
                      {booking.purpose}
                    </p>
                    {booking.isOwnBooking && (
                      <span className="rounded bg-(--primary-soft) px-1.5 py-0.5 text-[10px] font-semibold text-(--primary)">
                        You
                      </span>
                    )}
                  </div>
                  <p className="tabular-nums mt-1 text-xs text-(--text-secondary)">
                    {booking.room?.name || "Hall"} ·{" "}
                    {formatTimeIST(booking.startAt)} –{" "}
                    {formatTimeIST(booking.endAt)}
                  </p>
                </div>
                <StatusBadge status={booking.status} />
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
