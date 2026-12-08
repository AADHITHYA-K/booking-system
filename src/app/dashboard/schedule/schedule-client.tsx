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
import { useDashboardUser } from "@/components/dashboard-shell";
import { StatusBadge } from "@/components/status-badge";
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

type ViewMode = "DAY" | "WEEK" | "MONTH";

const FILTER_STATUSES = [
  { value: "ALL", label: "All statuses" },
  { value: "PENDING", label: "Awaiting approval" },
  { value: "APPROVED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "REJECTED", label: "Not approved" },
  { value: "CANCELLED", label: "Cancelled" },
];

export default function ScheduleClient() {
  const user = useDashboardUser();
  const role = user?.role?.toUpperCase() || "STUDENT";
  const isSupervisor = role === "SUPERVISOR" || role === "ADMIN";

  const [viewMode, setViewMode] = useState<ViewMode>("DAY");
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [bookings, setBookings] = useState<CalendarBooking[]>([]);
  const [rooms, setRooms] = useState<CalendarRoom[]>([]);
  const [scopeFilter, setScopeFilter] = useState<"all" | "mine">("all");
  const [roomFilter, setRoomFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [mobileRoomId, setMobileRoomId] = useState("ALL");
  const [selectedBooking, setSelectedBooking] =
    useState<CalendarBooking | null>(null);
  const [loading, setLoading] = useState(true);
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
        scope: scopeFilter,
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

      setError("");
      setRooms(roomsData.rooms || []);
      setBookings(calData.bookings || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load schedule."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchWindow.end, fetchWindow.start, roomFilter, scopeFilter, statusFilter]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (active) await loadSchedule();
    })();
    return () => {
      active = false;
    };
  }, [loadSchedule, refreshTick]);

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
            <div className="inline-flex rounded-lg border border-(--border) bg-(--surface) p-0.5">
              {(["DAY", "WEEK", "MONTH"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`h-8 rounded-md px-3 text-xs font-medium transition ${
                    viewMode === mode
                      ? "bg-(--primary) text-white"
                      : "text-(--text-secondary) hover:text-(--text-primary)"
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
              <span>Book room</span>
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
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-(--border) text-(--text-primary) hover:bg-(--surface-elevated)"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="tabular-nums min-w-45 px-2 text-center text-sm font-semibold text-(--text-primary)">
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
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-(--border) text-(--text-primary) hover:bg-(--surface-elevated)"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-lg border border-(--border) bg-(--surface-elevated) p-0.5"
                role="group"
                aria-label="Booking visibility scope"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (scopeFilter !== "all") {
                      setLoading(true);
                      setScopeFilter("all");
                    }
                  }}
                  className={`h-8 rounded-md px-3 text-xs font-medium transition ${
                    scopeFilter === "all"
                      ? "bg-(--surface) text-(--text-primary) shadow-xs"
                      : "text-(--text-secondary) hover:text-(--text-primary)"
                  }`}
                >
                  All halls
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (scopeFilter !== "mine") {
                      setLoading(true);
                      setScopeFilter("mine");
                    }
                  }}
                  className={`h-8 rounded-md px-3 text-xs font-medium transition ${
                    scopeFilter === "mine"
                      ? "bg-(--surface) text-(--text-primary) shadow-xs"
                      : "text-(--text-secondary) hover:text-(--text-primary)"
                  }`}
                >
                  My bookings
                </button>
              </div>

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

          <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-(--text-secondary)">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-semibold text-(--text-primary)">
                Spaces:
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

            <span className="text-xs text-(--text-secondary)">
              Timeline displays confirmed events
            </span>
          </div>

          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : error ? (
            <div className="rf-card border-(--danger-border) p-8 text-center">
              <p className="text-sm font-medium text-(--danger-text)">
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
                <div className="flex items-center justify-between border-b border-(--border) bg-(--surface-elevated) px-5 py-3">
                  <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-(--text-secondary)">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Day agenda · {formatDateShortIST(currentDate)}</span>
                  </h2>
                  <span className="tabular-nums text-xs font-medium text-(--text-secondary)">
                    {selectedDayBookings.length} booking
                    {selectedDayBookings.length === 1 ? "" : "s"}
                  </span>
                </div>

                {selectedDayBookings.length === 0 ? (
                  <div className="p-6 text-center text-xs text-(--text-secondary)">
                    All halls are open on this date. Click any open hour slot on
                    the timeline above to request a space.
                  </div>
                ) : (
                  <div className="divide-y divide-(--border)">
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
                          className="flex w-full flex-col justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-(--surface-elevated) sm:flex-row sm:items-center"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className="h-8 w-1 shrink-0 rounded-full"
                              style={{ backgroundColor: profile.accentHex }}
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium text-(--text-primary)">
                                  {booking.purpose}
                                </p>
                                {booking.isOwnBooking && (
                                  <span className="rounded bg-(--primary-soft) px-1.5 py-0.5 text-[10px] font-semibold text-(--primary)">
                                    Your booking
                                  </span>
                                )}
                              </div>
                              <p className="tabular-nums mt-0.5 text-xs text-(--text-secondary)">
                                {booking.room?.name || "Hall"} ·{" "}
                                {formatTimeIST(booking.startAt)} –{" "}
                                {formatTimeIST(booking.endAt)} ·{" "}
                                {booking.attendees} attendees
                                {isSupervisor && booking.requester?.name
                                  ? ` · ${booking.requester.name}`
                                  : ""}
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
                <div className="min-w-190">
                  <div className="grid grid-cols-[160px_repeat(7,minmax(0,1fr))] border-b border-(--border) bg-(--surface-elevated)">
                    <div className="p-3 text-xs font-semibold uppercase tracking-wider text-(--text-secondary)">
                      Space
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
                          className={`border-l border-(--border) p-3 text-left transition hover:bg-(--surface) ${
                            isToday ? "bg-(--primary-soft)" : ""
                          }`}
                        >
                          <p className="text-xs font-semibold text-(--text-primary)">
                            {day.toLocaleDateString("en-IN", {
                              weekday: "short",
                            })}
                          </p>
                          <p className="tabular-nums text-xs text-(--text-secondary)">
                            {day.toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                            })}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="divide-y divide-(--border)">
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
                              <p className="truncate text-sm font-semibold text-(--text-primary)">
                                {room.name}
                              </p>
                            </div>
                            <p className="tabular-nums pl-4.5 text-xs text-(--text-secondary)">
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
                                className="min-h-27 space-y-1.5 border-l border-(--border) p-2"
                              >
                                {dayItems.map((b) => (
                                  <button
                                    key={b.id}
                                    type="button"
                                    onClick={() => setSelectedBooking(b)}
                                    title={`${b.purpose} · ${formatTimeIST(
                                      b.startAt
                                    )}–${formatTimeIST(b.endAt)}`}
                                    className={`w-full rounded-md border border-(--border) px-2 py-1.5 text-left transition hover:shadow-sm ${profile.blockClass}`}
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
              <div className="grid grid-cols-7 border-b border-(--border) bg-(--surface-elevated)">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div
                    key={d}
                    className="py-2.5 text-center text-xs font-semibold uppercase tracking-wider text-(--text-secondary)"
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
                      className={`min-h-26 border-b border-r border-(--border) p-2 text-left transition hover:bg-(--surface-elevated) ${
                        inMonth
                          ? "bg-(--surface)"
                          : "bg-(--surface-elevated)/60"
                      }`}
                    >
                      <span
                        className={`tabular-nums inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                          isToday
                            ? "bg-(--primary) text-white"
                            : inMonth
                            ? "text-(--text-primary)"
                            : "text-(--text-secondary) opacity-60"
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
                          <p className="text-[10px] font-medium text-(--text-secondary)">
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
        showRequester={isSupervisor}
        footer={
          selectedBooking && (selectedBooking.isOwnBooking ||
          (isSupervisor && selectedBooking.status === "PENDING")) ? (
            <div className="flex flex-wrap gap-2">
              {isSupervisor && selectedBooking.status === "PENDING" && (
                <Link
                  href="/dashboard/supervisor"
                  onClick={() => setSelectedBooking(null)}
                  className="rf-btn rf-btn-primary flex-1"
                >
                  Review in requests
                </Link>
              )}
              {selectedBooking.isOwnBooking && (
                <Link
                  href="/dashboard/bookings"
                  onClick={() => setSelectedBooking(null)}
                  className="rf-btn rf-btn-secondary flex-1"
                >
                  Manage booking
                </Link>
              )}
            </div>
          ) : undefined
        }
      />
    </div>
  );
}
