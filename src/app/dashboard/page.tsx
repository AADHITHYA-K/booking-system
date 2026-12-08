"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  notifyNotificationsUpdated,
} from "@/components/dashboard-shell";
import { useToast } from "@/components/ui/toast";
import {
  getClientCache,
  invalidateClientCache,
  setClientCache,
} from "@/lib/client-cache";
import { useAutoCompleteRefresh } from "@/hooks/useAutoCompleteRefresh";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { StatusBadge } from "@/components/status-badge";
import { ConfirmDialog } from "@/components/confirm-modal";
import { WeeklyActivityStrip } from "@/components/calendar/WeeklyActivityStrip";
import { type CalendarBooking } from "@/components/calendar/types";
import { getISTParts } from "@/lib/booking-policy";
import {
  formatDateShortIST,
  formatTimeIST,
  getHallProfile,
} from "@/lib/ui-config";

type Room = {
  id: string;
  name: string;
  code?: string;
  capacity?: number;
  description?: string | null;
  isActive?: boolean;
};

type Booking = {
  id: string;
  purpose: string;
  status: string;
  startAt: string;
  endAt: string;
  attendees: number;
  room?: Room;
  createdAt?: string;
};

type PeriodOption =
  | "ALL"
  | "TODAY"
  | "LAST_7"
  | "NEXT_7"
  | "MONTH"
  | "CUSTOM";

const PERIOD_OPTIONS: { key: PeriodOption; label: string }[] = [
  { key: "ALL", label: "All time" },
  { key: "TODAY", label: "Today" },
  { key: "LAST_7", label: "Last 7 days" },
  { key: "NEXT_7", label: "Next 7 days" },
  { key: "MONTH", label: "This month" },
  { key: "CUSTOM", label: "Custom range" },
];

const RECENT_PAGE_SIZE = 5;

function toISTDateKey(input: string | Date): string {
  const p = getISTParts(typeof input === "string" ? new Date(input) : input);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(
    p.day
  ).padStart(2, "0")}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [rooms, setRooms] = useState<Room[]>(
    () =>
      getClientCache<{ rooms: Room[]; bookings: Booking[] }>("dashboard:data")
        ?.rooms ?? []
  );
  const [bookings, setBookings] = useState<Booking[]>(
    () =>
      getClientCache<{ rooms: Room[]; bookings: Booking[] }>("dashboard:data")
        ?.bookings ?? []
  );
  const [calendarBookings, setCalendarBookings] = useState<CalendarBooking[]>(
    () =>
      (getClientCache<{ rooms: Room[]; bookings: Booking[] }>(
        "dashboard:data"
      )?.bookings as unknown as CalendarBooking[]) ?? []
  );
  const [loading, setLoading] = useState(
    () => !getClientCache("dashboard:data")
  );
  const [error, setError] = useState("");
  const [nowMs] = useState(() => Date.now());
  const [todayKey] = useState(() => toISTDateKey(new Date()));

  const [periodFilter, setPeriodFilter] = useState<PeriodOption>("ALL");
  const [showPeriodMenu, setShowPeriodMenu] = useState(false);
  const periodPopoverRef = useRef<HTMLDivElement>(null);
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return toISTDateKey(d);
  });
  const [customEnd, setCustomEnd] = useState(() => toISTDateKey(new Date()));

  const [recentPage, setRecentPage] = useState(1);
  const [showRecentFilters, setShowRecentFilters] = useState(false);
  const [recentSearch, setRecentSearch] = useState("");
  const [recentRoomFilter, setRecentRoomFilter] = useState("ALL");
  const [recentStatusFilter, setRecentStatusFilter] = useState("ALL");
  const [recentPeriodFilter, setRecentPeriodFilter] = useState<
    "INHERIT" | "ALL" | "TODAY" | "LAST_7" | "MONTH"
  >("INHERIT");

  useEffect(() => {
    if (!showPeriodMenu) return;
    function onPointerDown(e: MouseEvent) {
      if (
        periodPopoverRef.current &&
        !periodPopoverRef.current.contains(e.target as Node)
      ) {
        setShowPeriodMenu(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setShowPeriodMenu(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [showPeriodMenu]);

  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancellationNote, setCancellationNote] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const [roomResponse, bookingResponse] = await Promise.all([
        fetch("/api/rooms/admin", { credentials: "include" }),
        fetch("/api/bookings", { credentials: "include" }),
      ]);

      if (bookingResponse.status === 401) {
        router.replace("/login");
        return;
      }

      if (!roomResponse.ok || !bookingResponse.ok) {
        throw new Error("Unable to load dashboard data.");
      }

      const roomData = await roomResponse.json();
      const bookingData = await bookingResponse.json();

      const fetchedRooms: Room[] = Array.isArray(roomData.rooms)
        ? roomData.rooms
        : [];
      const fetchedBookings: Booking[] = Array.isArray(bookingData.bookings)
        ? bookingData.bookings
        : [];

      setError("");
      setRooms(fetchedRooms);
      setBookings(fetchedBookings);
      setCalendarBookings(fetchedBookings as unknown as CalendarBooking[]);
      setClientCache("dashboard:data", {
        rooms: fetchedRooms,
        bookings: fetchedBookings,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading the dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (active) await loadDashboard();
    })();
    return () => {
      active = false;
    };
  }, [loadDashboard]);

  const handleAutoCompleteSync = useCallback(async () => {
    await loadDashboard();
    notifyNotificationsUpdated();
  }, [loadDashboard]);

  useAutoCompleteRefresh(bookings, handleAutoCompleteSync);

  const activeRooms = useMemo(
    () => rooms.filter((r) => r.isActive !== false),
    [rooms]
  );

  // Filter bookings for the KPI summary bar according to selected period
  const periodFilteredBookings = useMemo(() => {
    const todayDate = new Date(`${todayKey}T00:00:00+05:30`);
    const last7Start = new Date(todayDate);
    last7Start.setDate(last7Start.getDate() - 6);
    const last7StartKey = toISTDateKey(last7Start);

    const next7End = new Date(todayDate);
    next7End.setDate(next7End.getDate() + 6);
    const next7EndKey = toISTDateKey(next7End);

    const monthPrefix = todayKey.slice(0, 7);

    return bookings.filter((b) => {
      if (periodFilter === "ALL") return true;
      const bKey = toISTDateKey(b.startAt);
      if (periodFilter === "TODAY") return bKey === todayKey;
      if (periodFilter === "LAST_7") {
        return bKey >= last7StartKey && bKey <= todayKey;
      }
      if (periodFilter === "NEXT_7") {
        return bKey >= todayKey && bKey <= next7EndKey;
      }
      if (periodFilter === "MONTH") {
        return bKey.startsWith(monthPrefix);
      }
      if (periodFilter === "CUSTOM") {
        if (customStart && bKey < customStart) return false;
        if (customEnd && bKey > customEnd) return false;
      }
      return true;
    });
  }, [bookings, customEnd, customStart, periodFilter, todayKey]);

  const upcomingBookings = useMemo(() => {
    return bookings
      .filter((b) => {
        if (!b.startAt) return false;
        const status = b.status?.toUpperCase();
        if (
          status === "CANCELLED" ||
          status === "REJECTED" ||
          status === "COMPLETED"
        ) {
          return false;
        }
        return new Date(b.startAt).getTime() >= nowMs;
      })
      .sort(
        (a, b) =>
          new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
      );
  }, [bookings, nowMs]);

  const counts = useMemo(() => {
    const total = periodFilteredBookings.length;
    const confirmed = periodFilteredBookings.filter(
      (b) => b.status === "APPROVED"
    ).length;
    const completed = periodFilteredBookings.filter(
      (b) => b.status === "COMPLETED"
    ).length;
    return { total, confirmed, completed };
  }, [periodFilteredBookings]);

  const sortedRecentBookings = useMemo(() => {
    const query = recentSearch.trim().toLowerCase();
    const todayDate = new Date(`${todayKey}T00:00:00+05:30`);
    const last7Start = new Date(todayDate);
    last7Start.setDate(last7Start.getDate() - 6);
    const last7StartKey = toISTDateKey(last7Start);
    const monthPrefix = todayKey.slice(0, 7);

    const baseList =
      recentPeriodFilter === "INHERIT" ? periodFilteredBookings : bookings;

    return baseList
      .filter((b) => {
        if (recentPeriodFilter !== "INHERIT" && recentPeriodFilter !== "ALL") {
          const bKey = toISTDateKey(b.startAt);
          if (recentPeriodFilter === "TODAY" && bKey !== todayKey) return false;
          if (
            recentPeriodFilter === "LAST_7" &&
            (bKey < last7StartKey || bKey > todayKey)
          ) {
            return false;
          }
          if (recentPeriodFilter === "MONTH" && !bKey.startsWith(monthPrefix)) {
            return false;
          }
        }
        if (recentRoomFilter !== "ALL" && b.room?.id !== recentRoomFilter) {
          return false;
        }
        if (
          recentStatusFilter !== "ALL" &&
          b.status?.toUpperCase() !== recentStatusFilter
        ) {
          return false;
        }
        if (query) {
          const purpose = b.purpose?.toLowerCase() ?? "";
          const roomName = b.room?.name?.toLowerCase() ?? "";
          if (!purpose.includes(query) && !roomName.includes(query)) {
            return false;
          }
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt || b.startAt).getTime() -
          new Date(a.createdAt || a.startAt).getTime()
      );
  }, [
    bookings,
    periodFilteredBookings,
    recentPeriodFilter,
    recentRoomFilter,
    recentSearch,
    recentStatusFilter,
    todayKey,
  ]);

  const totalRecentPages = Math.max(
    1,
    Math.ceil(sortedRecentBookings.length / RECENT_PAGE_SIZE)
  );
  const safeRecentPage = Math.min(recentPage, totalRecentPages);

  const paginatedRecentBookings = useMemo(() => {
    const startIdx = (safeRecentPage - 1) * RECENT_PAGE_SIZE;
    return sortedRecentBookings.slice(startIdx, startIdx + RECENT_PAGE_SIZE);
  }, [safeRecentPage, sortedRecentBookings]);

  async function confirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/bookings/${cancelTarget.id}/cancel`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          cancellationNote: cancellationNote.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Unable to cancel booking.");
      }
      setBookings((prev) =>
        prev.map((b) =>
          b.id === cancelTarget.id ? { ...b, status: "CANCELLED" } : b
        )
      );
      setCalendarBookings((prev) =>
        prev.map((b) =>
          b.id === cancelTarget.id ? { ...b, status: "CANCELLED" } : b
        )
      );
      notifyNotificationsUpdated();
      invalidateClientCache();
      showToast({
        type: "success",
        title: "Booking cancelled",
        description: cancelTarget.purpose,
      });
      setCancelTarget(null);
      setCancellationNote("");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Cancellation failed.";
      setError(msg);
      showToast({ type: "error", title: "Cancellation failed", description: msg });
    } finally {
      setCancelling(false);
    }
  }

  const recentColumns: DataTableColumn<Booking>[] = [
    {
      key: "sno",
      header: "S.No",
      className: "w-16",
      render: (_b, idx) => (
        <span className="tabular-nums font-medium text-[var(--text-secondary)]">
          {(safeRecentPage - 1) * RECENT_PAGE_SIZE + idx + 1}
        </span>
      ),
    },
    {
      key: "hall",
      header: "Room",
      render: (b) => (
        <span className="font-medium text-[var(--text-primary)]">
          {b.room?.name || "Hall"}
        </span>
      ),
    },
    {
      key: "purpose",
      header: "Purpose",
      render: (b) => b.purpose,
    },
    {
      key: "datetime",
      header: "Date & time",
      render: (b) => (
        <span className="tabular-nums text-[var(--text-secondary)]">
          {formatDateShortIST(b.startAt)} · {formatTimeIST(b.startAt)}
        </span>
      ),
    },
    {
      key: "attendees",
      header: "Attendees",
      align: "right",
      render: (b) => <span className="tabular-nums">{b.attendees}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (b) => <StatusBadge status={b.status} />,
    },
  ];

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl pb-10">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl">
        <div className="rf-card border-[var(--danger-border)] p-6">
          <h2 className="text-sm font-semibold text-[var(--danger-text)]">
            Unable to load dashboard
          </h2>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadDashboard();
            }}
            className="rf-btn rf-btn-primary mt-4"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const nextUpcoming = upcomingBookings[0];
  const activePeriodLabel =
    PERIOD_OPTIONS.find((p) => p.key === periodFilter)?.label || "All time";
  const effectiveRecentPeriodLabel =
    recentPeriodFilter === "INHERIT"
      ? activePeriodLabel
      : PERIOD_OPTIONS.find((p) => p.key === recentPeriodFilter)?.label ||
        "All time";
  const activeRecentFilterCount =
    (recentSearch.trim() !== "" ? 1 : 0) +
    (recentRoomFilter !== "ALL" ? 1 : 0) +
    (recentStatusFilter !== "ALL" ? 1 : 0) +
    (recentPeriodFilter !== "INHERIT" ? 1 : 0);
  const hasRecentFilters = activeRecentFilterCount > 0;

  function resetRecentFilters() {
    setRecentSearch("");
    setRecentRoomFilter("ALL");
    setRecentStatusFilter("ALL");
    setRecentPeriodFilter("INHERIT");
    setRecentPage(1);
  }
  const rangeStartNum =
    sortedRecentBookings.length === 0
      ? 0
      : (safeRecentPage - 1) * RECENT_PAGE_SIZE + 1;
  const rangeEndNum = Math.min(
    safeRecentPage * RECENT_PAGE_SIZE,
    sortedRecentBookings.length
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <PageHeader
        title="Dashboard"
        description="Manage rooms, confirm hall bookings immediately, and inspect daily schedules."
        actions={
          <>
            <Link href="/dashboard/rooms" className="rf-btn rf-btn-secondary">
              <Building2 className="h-4 w-4" aria-hidden="true" />
              <span>Manage rooms</span>
            </Link>
            <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Book a Hall</span>
            </Link>
          </>
        }
      />

      {/* Compact Overview Filter Header above Booking Metrics */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Overview
          </h2>
          <span className="tabular-nums rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
            {counts.total} booking{counts.total === 1 ? "" : "s"} ·{" "}
            {activePeriodLabel}
          </span>
        </div>

        <div className="relative" ref={periodPopoverRef}>
          <button
            type="button"
            onClick={() => setShowPeriodMenu((prev) => !prev)}
            aria-expanded={showPeriodMenu}
            aria-label="Filter booking metrics by period"
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition ${
              showPeriodMenu || periodFilter !== "ALL"
                ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{periodFilter === "ALL" ? "Filter" : activePeriodLabel}</span>
            {periodFilter !== "ALL" && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-[var(--primary)]"
                aria-hidden="true"
              />
            )}
          </button>

          {showPeriodMenu && (
            <div className="rf-card absolute right-0 z-30 mt-2 w-72 p-3 shadow-lg">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <CalendarDays
                    className="h-3.5 w-3.5 text-[var(--primary)]"
                    aria-hidden="true"
                  />
                  <span>Period filter</span>
                </span>
                {periodFilter !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => {
                      setPeriodFilter("ALL");
                      setRecentPage(1);
                      setShowPeriodMenu(false);
                    }}
                    className="text-xs font-medium text-[var(--primary)] hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {PERIOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setPeriodFilter(opt.key);
                      setRecentPage(1);
                      if (opt.key !== "CUSTOM") {
                        setShowPeriodMenu(false);
                      }
                    }}
                    className={`h-8 rounded-md border px-2.5 text-left text-xs font-medium transition ${
                      periodFilter === opt.key
                        ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                        : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {periodFilter === "CUSTOM" && (
                <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                        From
                      </span>
                      <input
                        aria-label="Filter start date"
                        type="date"
                        value={customStart}
                        onChange={(e) => {
                          setCustomStart(e.target.value);
                          setRecentPage(1);
                        }}
                        style={{ minHeight: "32px", height: "32px" }}
                        className="rf-input tabular-nums px-2 text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                        To
                      </span>
                      <input
                        aria-label="Filter end date"
                        type="date"
                        value={customEnd}
                        onChange={(e) => {
                          setCustomEnd(e.target.value);
                          setRecentPage(1);
                        }}
                        style={{ minHeight: "32px", height: "32px" }}
                        className="rf-input tabular-nums px-2 text-xs"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <section
        aria-label="Booking metrics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatCard
          label="Bookings in period"
          value={counts.total}
          icon={ClipboardList}
          subtext={activePeriodLabel}
        />
        <StatCard
          label="Confirmed"
          value={counts.confirmed}
          icon={CalendarCheck}
          tone="primary"
          subtext={`In ${activePeriodLabel.toLowerCase()}`}
        />
        <StatCard
          label="Active rooms"
          value={activeRooms.length}
          icon={Building2}
          tone="success"
          subtext={`Of ${rooms.length} total rooms`}
        />
        <StatCard
          label="Completed sessions"
          value={counts.completed}
          icon={CheckCircle2}
          subtext={`In ${activePeriodLabel.toLowerCase()}`}
        />
      </section>

      {/* Featured Next Upcoming Booking */}
      <section aria-labelledby="upcoming-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2
            id="upcoming-heading"
            className="text-sm font-semibold text-[var(--text-primary)]"
          >
            Next upcoming booking
          </h2>
          {upcomingBookings.length > 1 && (
            <Link
              href="/dashboard/bookings"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
            >
              <span>View all ({upcomingBookings.length})</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>

        {!nextUpcoming ? (
          <div className="rf-card flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                No upcoming bookings scheduled
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                All halls are currently clear ahead. Create a new booking in
                seconds.
              </p>
            </div>
            <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
              Book a Hall
            </Link>
          </div>
        ) : (
          <div className="rf-card p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                      getHallProfile(
                        nextUpcoming.room?.name,
                        nextUpcoming.room?.code
                      ).tagClass
                    }`}
                  >
                    {nextUpcoming.room?.name || "Hall"}
                  </span>
                  <StatusBadge status={nextUpcoming.status} />
                </div>

                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  {nextUpcoming.purpose}
                </h3>

                <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                  {formatDateShortIST(nextUpcoming.startAt)} ·{" "}
                  {formatTimeIST(nextUpcoming.startAt)} –{" "}
                  {formatTimeIST(nextUpcoming.endAt)} · {nextUpcoming.attendees}{" "}
                  attendees
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/dashboard/schedule"
                  className="rf-btn rf-btn-secondary"
                >
                  Open schedule
                </Link>
                {(nextUpcoming.status === "APPROVED" ||
                  nextUpcoming.status === "PENDING") && (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelTarget(nextUpcoming);
                      setCancellationNote("");
                    }}
                    className="rf-btn rf-btn-danger"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      <WeeklyActivityStrip rooms={activeRooms} bookings={calendarBookings} />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Recent bookings
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {effectiveRecentPeriodLabel} · Sorted by most recently created
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowRecentFilters((prev) => !prev)}
              aria-expanded={showRecentFilters}
              aria-label="Toggle recent bookings filters"
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition ${
                showRecentFilters || hasRecentFilters
                  ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filter</span>
              {activeRecentFilterCount > 0 && (
                <span className="tabular-nums inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[10px] font-semibold text-white">
                  {activeRecentFilterCount}
                </span>
              )}
            </button>

            <Link
              href="/dashboard/bookings"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
            >
              <span>All bookings</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="rf-card overflow-hidden">
          {showRecentFilters && (
            <div className="grid gap-2.5 border-b border-[var(--border)] bg-[var(--surface-elevated)]/40 px-4 py-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
              <div className="relative sm:col-span-2 lg:col-span-4">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={recentSearch}
                  onChange={(e) => {
                    setRecentSearch(e.target.value);
                    setRecentPage(1);
                  }}
                  placeholder="Search purpose or room..."
                  aria-label="Filter recent bookings by purpose or room"
                  className="rf-input h-9 min-h-0 pl-9 text-xs"
                />
              </div>

              <div className="lg:col-span-3">
                <select
                  value={recentPeriodFilter}
                  onChange={(e) => {
                    setRecentPeriodFilter(
                      e.target.value as
                        | "INHERIT"
                        | "ALL"
                        | "TODAY"
                        | "LAST_7"
                        | "MONTH"
                    );
                    setRecentPage(1);
                  }}
                  aria-label="Filter recent bookings by period"
                  className="rf-select h-9 min-h-0 text-xs"
                >
                  <option value="INHERIT">Period: {activePeriodLabel}</option>
                  <option value="ALL">All time</option>
                  <option value="TODAY">Today</option>
                  <option value="LAST_7">Last 7 days</option>
                  <option value="MONTH">This month</option>
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  value={recentRoomFilter}
                  onChange={(e) => {
                    setRecentRoomFilter(e.target.value);
                    setRecentPage(1);
                  }}
                  aria-label="Filter recent bookings by room"
                  className="rf-select h-9 min-h-0 text-xs"
                >
                  <option value="ALL">All rooms</option>
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 lg:col-span-3">
                <select
                  value={recentStatusFilter}
                  onChange={(e) => {
                    setRecentStatusFilter(e.target.value);
                    setRecentPage(1);
                  }}
                  aria-label="Filter recent bookings by status"
                  className="rf-select h-9 min-h-0 flex-1 text-xs"
                >
                  <option value="ALL">All statuses</option>
                  <option value="APPROVED">Confirmed</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>

                {hasRecentFilters && (
                  <button
                    type="button"
                    onClick={resetRecentFilters}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <DataTable
            embedded
            columns={recentColumns}
            data={paginatedRecentBookings}
            rowKey={(b) => b.id}
            emptyState={
              <EmptyState
                icon={ClipboardList}
                title={
                  hasRecentFilters
                    ? "No matching recent bookings"
                    : "No bookings in selected period"
                }
                description={
                  hasRecentFilters
                    ? "No bookings match the current search or filter options."
                    : "Try choosing a broader period filter or create a new hall booking."
                }
                action={
                  hasRecentFilters ? (
                    <button
                      type="button"
                      onClick={resetRecentFilters}
                      className="rf-btn rf-btn-secondary"
                    >
                      Reset filters
                    </button>
                  ) : (
                    <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
                      Book a Hall
                    </Link>
                  )
                }
              />
            }
          />

          {sortedRecentBookings.length > 0 && (
            <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface-elevated)]/60 px-4 py-3 sm:flex-row">
              <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                Showing{" "}
                <span className="font-semibold text-[var(--text-primary)]">
                  {rangeStartNum}–{rangeEndNum}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-[var(--text-primary)]">
                  {sortedRecentBookings.length}
                </span>{" "}
                bookings
              </p>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeRecentPage <= 1}
                  onClick={() => setRecentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-elevated)] disabled:opacity-45"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </button>

                {Array.from({ length: totalRecentPages }, (_, i) => i + 1).map(
                  (pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setRecentPage(pageNum)}
                      aria-current={
                        pageNum === safeRecentPage ? "page" : undefined
                      }
                      className={`tabular-nums inline-flex h-8 min-w-[32px] items-center justify-center rounded-md border px-2 text-xs font-medium transition ${
                        pageNum === safeRecentPage
                          ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {pageNum}
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={safeRecentPage >= totalRecentPages}
                  onClick={() =>
                    setRecentPage((p) => Math.min(totalRecentPages, p + 1))
                  }
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-elevated)] disabled:opacity-45"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={cancelTarget !== null}
        title="Cancel booking"
        description={
          cancelTarget
            ? `Cancel "${cancelTarget.purpose}" in ${
                cancelTarget.room?.name || "this hall"
              }?`
            : ""
        }
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        variant="danger"
        loading={cancelling}
        onConfirm={confirmCancel}
        onCancel={() => {
          if (!cancelling) {
            setCancelTarget(null);
            setCancellationNote("");
          }
        }}
      >
        <div>
          <label htmlFor="overviewCancelNote" className="rf-label">
            Cancellation note (optional)
          </label>
          <textarea
            id="overviewCancelNote"
            value={cancellationNote}
            onChange={(e) => setCancellationNote(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Optional note..."
            className="rf-textarea"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
