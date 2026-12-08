"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { notifyNotificationsUpdated } from "@/components/dashboard-shell";
import { useAutoCompleteRefresh } from "@/hooks/useAutoCompleteRefresh";
import { PageHeader } from "@/components/ui/PageHeader";
import { FilterBar } from "@/components/ui/FilterBar";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { BookingDetailsDrawer } from "@/components/ui/BookingDetailsDrawer";
import { MiniMonthCalendar } from "@/components/calendar/MiniMonthCalendar";
import { OccupancyAnalytics } from "@/components/calendar/OccupancyAnalytics";
import { DayResourceTimeline } from "@/components/calendar/DayResourceTimeline";
import {
  dateKeyIST,
  dateKeyLocal,
  getWeekStart,
  type CalendarBooking,
  type CalendarRoom,
} from "@/components/calendar/types";
import {
  formatDateLongIST,
  formatDateShortIST,
  formatTimeIST,
  getHallProfile,
} from "@/lib/ui-config";
import { getClientCache, setClientCache } from "@/lib/client-cache";

type ViewMode = "DAY" | "WEEK" | "MONTH";

const FILTER_STATUSES = [
  { value: "ALL", label: "All statuses" },
  { value: "APPROVED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export default function SchedulePage() {
  const [viewMode, setViewMode] = useState<ViewMode>("DAY");
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [bookings, setBookings] = useState<CalendarBooking[]>(
    () => getClientCache<CalendarBooking[]>("schedule:bookings:latest") ?? []
  );
  const [rooms, setRooms] = useState<CalendarRoom[]>(
    () => getClientCache<CalendarRoom[]>("schedule:rooms") ?? []
  );
  const [roomFilter, setRoomFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [mobileRoomId, setMobileRoomId] = useState("ALL");
  const [selectedBooking, setSelectedBooking] =
    useState<CalendarBooking | null>(null);
  const [loading, setLoading] = useState(
    () =>
      !getClientCache("schedule:bookings:latest") ||
      !getClientCache("schedule:rooms")
  );
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [todayKey] = useState(() => dateKeyLocal(new Date()));

  const fetchWindow = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const monthStart = new Date(year, month, 1);
    const monthEnd = new Date(year, month + 1, 0);

    const weekStart = getWeekStart(currentDate);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);

    const start = weekStart < monthStart ? weekStart : monthStart;
    const end = weekEnd > monthEnd ? weekEnd : monthEnd;

    return {
      start: dateKeyLocal(start),
      end: dateKeyLocal(end),
      weekStart,
      weekEnd,
    };
  }, [currentDate]);

  const loadSchedule = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        start: fetchWindow.start,
        end: fetchWindow.end,
      });
      if (roomFilter !== "ALL") params.set("roomId", roomFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);

      const [roomsRes, calRes] = await Promise.all([
        fetch("/api/rooms", { credentials: "include" }),
        fetch(`/api/bookings/calendar?${params.toString()}`, {
          credentials: "include",
        }),
      ]);

      const roomsData = await roomsRes.json();
      const calData = await calRes.json();

      if (!roomsRes.ok || !roomsData.success) {
        throw new Error(roomsData.message || "Unable to load halls.");
      }
      if (!calRes.ok || !calData.success) {
        throw new Error(calData.message || "Unable to load schedule.");
      }

      const nextRooms: CalendarRoom[] = roomsData.rooms || [];
      const nextBookings: CalendarBooking[] = calData.bookings || [];
      setError("");
      setRooms(nextRooms);
      setBookings(nextBookings);
      setClientCache("schedule:rooms", nextRooms);
      if (roomFilter === "ALL" && statusFilter === "ALL") {
        setClientCache("schedule:bookings:latest", nextBookings);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load schedule."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchWindow.end, fetchWindow.start, roomFilter, statusFilter]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (active) await loadSchedule();
    })();
    return () => {
      active = false;
    };
  }, [loadSchedule, refreshTick]);

  const handleAutoCompleteSync = useCallback(async () => {
    await loadSchedule();
    notifyNotificationsUpdated();
  }, [loadSchedule]);

  useAutoCompleteRefresh(bookings, handleAutoCompleteSync);

  const displayedRooms = useMemo(() => {
    if (roomFilter === "ALL") return rooms;
    return rooms.filter((r) => r.id === roomFilter);
  }, [roomFilter, rooms]);

  const bookingsByDate = useMemo(() => {
    const map: Record<string, CalendarBooking[]> = {};
    for (const b of bookings) {
      const key = dateKeyIST(b.startAt);
      if (!map[key]) map[key] = [];
      map[key].push(b);
    }
    for (const list of Object.values(map)) {
      list.sort(
        (a, b) =>
          new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
      );
    }
    return map;
  }, [bookings]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(fetchWindow.weekStart);
      d.setDate(fetchWindow.weekStart.getDate() + i);
      return d;
    });
  }, [fetchWindow.weekStart]);

  const monthDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const first = new Date(year, month, 1);
    const last = new Date(year, month + 1, 0);
    const offset = first.getDay();
    const days: Date[] = [];

    for (let i = 0; i < offset; i++) {
      days.push(new Date(year, month, 1 - offset + i));
    }
    for (let d = 1; d <= last.getDate(); d++) {
      days.push(new Date(year, month, d));
    }
    while (days.length % 7 !== 0) {
      const next = days.length - offset - last.getDate() + 1;
      days.push(new Date(year, month + 1, next));
    }
    return days;
  }, [currentDate]);

  function navigate(direction: -1 | 1) {
    setLoading(true);
    const d = new Date(currentDate);
    if (viewMode === "DAY") {
      d.setDate(d.getDate() + direction);
    } else if (viewMode === "WEEK") {
      d.setDate(d.getDate() + direction * 7);
    } else {
      d.setMonth(d.getMonth() + direction);
    }
    setCurrentDate(d);
  }

  function handleMiniMonthOffset(offset: -1 | 1) {
    setLoading(true);
    setCurrentDate(
      new Date(currentDate.getFullYear(), currentDate.getMonth() + offset, 1)
    );
  }

  function handleSelectMiniDate(date: Date) {
    if (
      date.getMonth() !== currentDate.getMonth() ||
      date.getFullYear() !== currentDate.getFullYear()
    ) {
      setLoading(true);
    }
    setCurrentDate(date);
    if (viewMode === "MONTH") {
      setViewMode("DAY");
    }
  }

  function goToToday() {
    setLoading(true);
    setCurrentDate(new Date());
  }

  const currentKey = dateKeyLocal(currentDate);
  const selectedDayBookings = bookingsByDate[currentKey] || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <PageHeader
        title="Schedule"
        description="Interactive hall resource timeline, live space utilization, and shared calendar."
        actions={
          <>
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
              {(["DAY", "WEEK", "MONTH"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`h-8 rounded-md px-3 text-xs font-medium transition ${
                    viewMode === mode
                      ? "bg-[var(--primary)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {mode.charAt(0) + mode.slice(1).toLowerCase()}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={goToToday}
              className="rf-btn rf-btn-secondary"
            >
              Today
            </button>

            <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Book a Hall</span>
            </Link>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[296px_minmax(0,1fr)]">
        <aside className="space-y-5">
          <MiniMonthCalendar
            selectedDate={currentDate}
            todayKey={todayKey}
            bookingsByDate={bookingsByDate}
            onSelectDate={handleSelectMiniDate}
            onChangeMonth={handleMiniMonthOffset}
          />

          <OccupancyAnalytics
            rooms={displayedRooms}
            dayBookings={selectedDayBookings}
            label={
              currentKey === todayKey
                ? "Today’s capacity snapshot"
                : `${formatDateShortIST(currentDate)} capacity`
            }
          />
        </aside>

        <div className="space-y-5">
          <FilterBar>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Previous period"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="tabular-nums min-w-[180px] px-2 text-center text-sm font-semibold text-[var(--text-primary)]">
                {viewMode === "DAY"
                  ? formatDateLongIST(currentDate)
                  : viewMode === "WEEK"
                  ? `${formatDateShortIST(
                      fetchWindow.weekStart
                    )} – ${formatDateShortIST(fetchWindow.weekEnd)}`
                  : currentDate.toLocaleDateString("en-IN", {
                      month: "long",
                      year: "numeric",
                    })}
              </span>
              <button
                type="button"
                onClick={() => navigate(1)}
                aria-label="Next period"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by hall"
                value={roomFilter}
                onChange={(e) => {
                  setLoading(true);
                  setRoomFilter(e.target.value);
                }}
                className="rf-select w-full sm:w-40"
              >
                <option value="ALL">All halls</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setLoading(true);
                  setStatusFilter(e.target.value);
                }}
                className="rf-select w-full sm:w-44"
              >
                {FILTER_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setRefreshTick((t) => t + 1);
                }}
                className="rf-btn rf-btn-secondary"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>
          </FilterBar>

          <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-[var(--text-secondary)]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-semibold text-[var(--text-primary)]">
                Halls:
              </span>
              {rooms.map((r) => {
                const profile = getHallProfile(r.name, r.code);
                return (
                  <span key={r.id} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: profile.accentHex }}
                    />
                    <span>{r.name}</span>
                  </span>
                );
              })}
            </div>

            <span className="text-xs text-[var(--text-secondary)]">
              Timeline displays confirmed events
            </span>
          </div>

          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : error ? (
            <div className="rf-card border-[var(--danger-border)] p-8 text-center">
              <p className="text-sm font-medium text-[var(--danger-text)]">
                {error}
              </p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setRefreshTick((t) => t + 1);
                }}
                className="rf-btn rf-btn-primary mt-4"
              >
                Retry
              </button>
            </div>
          ) : viewMode === "DAY" ? (
            <>
              <DayResourceTimeline
                rooms={displayedRooms}
                dayBookings={selectedDayBookings}
                isToday={currentKey === todayKey}
                selectedDateKey={currentKey}
                mobileRoomId={mobileRoomId}
                onSelectMobileRoom={setMobileRoomId}
                onSelectBooking={setSelectedBooking}
              />

              <section className="rf-card overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-elevated)] px-5 py-3">
                  <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Day agenda · {formatDateShortIST(currentDate)}</span>
                  </h2>
                  <span className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
                    {selectedDayBookings.length} booking
                    {selectedDayBookings.length === 1 ? "" : "s"}
                  </span>
                </div>

                {selectedDayBookings.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
                    All halls are open on this date. Click any open hour slot on
                    the timeline above to book a hall.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {selectedDayBookings.map((booking) => {
                      const profile = getHallProfile(
                        booking.room?.name,
                        booking.room?.code
                      );
                      return (
                        <button
                          key={booking.id}
                          type="button"
                          onClick={() => setSelectedBooking(booking)}
                          className="flex w-full flex-col justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-[var(--surface-elevated)] sm:flex-row sm:items-center"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className="h-8 w-1 shrink-0 rounded-full"
                              style={{ backgroundColor: profile.accentHex }}
                            />
                            <div>
                              <p className="text-sm font-medium text-[var(--text-primary)]">
                                {booking.purpose}
                              </p>
                              <p className="tabular-nums mt-0.5 text-xs text-[var(--text-secondary)]">
                                {booking.room?.name || "Hall"} ·{" "}
                                {formatTimeIST(booking.startAt)} –{" "}
                                {formatTimeIST(booking.endAt)} ·{" "}
                                {booking.attendees} attendees
                              </p>
                            </div>
                          </div>
                          <StatusBadge status={booking.status} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : viewMode === "WEEK" ? (
            <div className="rf-card overflow-hidden">
              <div className="overflow-x-auto">
                <div className="min-w-[760px]">
                  <div className="grid grid-cols-[160px_repeat(7,minmax(0,1fr))] border-b border-[var(--border)] bg-[var(--surface-elevated)]">
                    <div className="p-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Hall
                    </div>
                    {weekDays.map((day) => {
                      const key = dateKeyLocal(day);
                      const isToday = key === todayKey;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setCurrentDate(day);
                            setViewMode("DAY");
                          }}
                          className={`border-l border-[var(--border)] p-3 text-left transition hover:bg-[var(--surface)] ${
                            isToday ? "bg-[var(--primary-soft)]" : ""
                          }`}
                        >
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {day.toLocaleDateString("en-IN", {
                              weekday: "short",
                            })}
                          </p>
                          <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                            {day.toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                            })}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="divide-y divide-[var(--border)]">
                    {displayedRooms.map((room) => {
                      const profile = getHallProfile(room.name, room.code);
                      return (
                        <div
                          key={room.id}
                          className="grid grid-cols-[160px_repeat(7,minmax(0,1fr))]"
                        >
                          <div className="p-3">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: profile.accentHex }}
                              />
                              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                {room.name}
                              </p>
                            </div>
                            <p className="tabular-nums pl-4.5 text-xs text-[var(--text-secondary)]">
                              {room.capacity} seats
                            </p>
                          </div>

                          {weekDays.map((day) => {
                            const key = dateKeyLocal(day);
                            const dayItems = (bookingsByDate[key] || []).filter(
                              (b) => (b.room?.id || b.roomId) === room.id
                            );
                            return (
                              <div
                                key={key}
                                className="min-h-[108px] space-y-1.5 border-l border-[var(--border)] p-2"
                              >
                                {dayItems.map((b) => (
                                  <button
                                    key={b.id}
                                    type="button"
                                    onClick={() => setSelectedBooking(b)}
                                    title={`${b.purpose} · ${formatTimeIST(
                                      b.startAt
                                    )}–${formatTimeIST(b.endAt)}`}
                                    className={`w-full rounded-md border border-[var(--border)] px-2 py-1.5 text-left transition hover:shadow-sm ${profile.blockClass}`}
                                  >
                                    <p className="truncate text-[11px] font-semibold">
                                      {b.purpose}
                                    </p>
                                    <p className="tabular-nums text-[10px] opacity-80">
                                      {formatTimeIST(b.startAt)}
                                    </p>
                                  </button>
                                ))}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rf-card overflow-hidden">
              <div className="grid grid-cols-7 border-b border-[var(--border)] bg-[var(--surface-elevated)]">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div
                    key={d}
                    className="py-2.5 text-center text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
                  >
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7">
                {monthDays.map((day) => {
                  const key = dateKeyLocal(day);
                  const dayBookings = bookingsByDate[key] || [];
                  const inMonth = day.getMonth() === currentDate.getMonth();
                  const isToday = key === todayKey;

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setCurrentDate(day);
                        setViewMode("DAY");
                      }}
                      className={`min-h-[104px] border-b border-r border-[var(--border)] p-2 text-left transition hover:bg-[var(--surface-elevated)] ${
                        inMonth
                          ? "bg-[var(--surface)]"
                          : "bg-[var(--surface-elevated)]/60"
                      }`}
                    >
                      <span
                        className={`tabular-nums inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                          isToday
                            ? "bg-[var(--primary)] text-white"
                            : inMonth
                            ? "text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)] opacity-60"
                        }`}
                      >
                        {day.getDate()}
                      </span>
                      <div className="mt-1.5 space-y-1">
                        {dayBookings.slice(0, 2).map((b) => {
                          const p = getHallProfile(b.room?.name, b.room?.code);
                          return (
                            <div
                              key={b.id}
                              className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${p.blockClass}`}
                            >
                              {b.purpose}
                            </div>
                          );
                        })}
                        {dayBookings.length > 2 && (
                          <p className="text-[10px] font-medium text-[var(--text-secondary)]">
                            +{dayBookings.length - 2} more
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <BookingDetailsDrawer
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
        footer={
          selectedBooking ? (
            <Link
              href="/dashboard/bookings"
              onClick={() => setSelectedBooking(null)}
              className="rf-btn rf-btn-primary w-full"
            >
              Manage in All Bookings
            </Link>
          ) : undefined
        }
      />
    </div>
  );
}
