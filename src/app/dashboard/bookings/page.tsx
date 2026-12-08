"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Eye,
  FileText,
  Pencil,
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
import { ClockTimePicker } from "@/components/ui/ClockTimePicker";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { BookingDetailsDrawer } from "@/components/ui/BookingDetailsDrawer";
import { StatusBadge } from "@/components/status-badge";
import { ConfirmDialog } from "@/components/confirm-modal";
import {
  exportBookingsToCsv,
  exportBookingsToPdf,
} from "@/lib/booking-export";
import { BOOKING_POLICY, getISTParts } from "@/lib/booking-policy";
import {
  formatDateShortIST,
  formatTimeIST,
  getHallProfile,
} from "@/lib/ui-config";

type Room = {
  id: string;
  name: string;
  code: string;
  capacity?: number;
  location?: string | null;
  isActive?: boolean;
};

type Booking = {
  id: string;
  purpose: string;
  description?: string | null;
  attendees: number;
  startAt: string;
  endAt: string;
  status: string;
  reviewNote?: string | null;
  createdAt?: string;
  roomId?: string;
  room?: Room;
};

type PeriodFilter = "ALL" | "TODAY" | "LAST_7" | "WEEK" | "MONTH" | "CUSTOM";

const BOOKINGS_PAGE_SIZE = 10;

const PERIOD_OPTIONS: { key: PeriodFilter; label: string }[] = [
  { key: "ALL", label: "All time" },
  { key: "TODAY", label: "Today" },
  { key: "LAST_7", label: "Last 7 days" },
  { key: "WEEK", label: "Next 7 days" },
  { key: "MONTH", label: "This month" },
  { key: "CUSTOM", label: "Custom range" },
];

const STATUS_TABS = [
  { key: "ALL", label: "All statuses" },
  { key: "APPROVED", label: "Confirmed" },
  { key: "COMPLETED", label: "Completed" },
  { key: "CANCELLED", label: "Cancelled" },
] as const;

function timeStrToMinutes(timeStr: string): number {
  const [hStr, mStr] = timeStr.split(":");
  return Number(hStr) * 60 + Number(mStr);
}

function minutesToTimeStr(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function toISTDateKey(input: string | Date): string {
  const p = getISTParts(typeof input === "string" ? new Date(input) : input);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(
    p.day
  ).padStart(2, "0")}`;
}

function toISTTimeValue(input: string | Date): string {
  const p = getISTParts(typeof input === "string" ? new Date(input) : input);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(
    2,
    "0"
  )}`;
}

export default function AllBookingsPage() {
  const { showToast } = useToast();

  const [bookings, setBookings] = useState<Booking[]>(
    () =>
      getClientCache<{ bookings: Booking[]; rooms: Room[] }>("bookings:data")
        ?.bookings ?? []
  );
  const [rooms, setRooms] = useState<Room[]>(
    () =>
      getClientCache<{ bookings: Booking[]; rooms: Room[] }>("bookings:data")
        ?.rooms ?? []
  );
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [roomFilter, setRoomFilter] = useState("ALL");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("ALL");
  const [customStart, setCustomStart] = useState(() =>
    toISTDateKey(new Date())
  );
  const [customEnd, setCustomEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toISTDateKey(d);
  });
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(
    () => !getClientCache("bookings:data")
  );
  const [error, setError] = useState("");
  const [todayKey] = useState(() => toISTDateKey(new Date()));

  const [detailBooking, setDetailBooking] = useState<Booking | null>(null);

  // Edit booking modal state
  const [editTarget, setEditTarget] = useState<Booking | null>(null);
  const [editForm, setEditForm] = useState({
    roomId: "",
    date: "",
    startTime: "10:00",
    endTime: "11:00",
    purpose: "",
    attendees: "10",
    description: "",
  });
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Cancel / Complete confirmation
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancellationNote, setCancellationNote] = useState("");
  const [cancelLoading, setCancelLoading] = useState(false);

  const [completeTarget, setCompleteTarget] = useState<Booking | null>(null);
  const [completeLoading, setCompleteLoading] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [bookingsRes, roomsRes] = await Promise.all([
        fetch("/api/bookings", { credentials: "include" }),
        fetch("/api/rooms", { credentials: "include" }),
      ]);
      const bookingsData = await bookingsRes.json();
      const roomsData = roomsRes.ok ? await roomsRes.json() : { rooms: [] };

      if (!bookingsRes.ok || !bookingsData.success) {
        throw new Error(bookingsData.message || "Unable to load bookings.");
      }

      const nextBookings = bookingsData.bookings || [];
      const nextRooms = roomsData.rooms || [];
      setError("");
      setBookings(nextBookings);
      setRooms(nextRooms);
      setClientCache("bookings:data", {
        bookings: nextBookings,
        rooms: nextRooms,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load bookings."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (active) await loadData();
    })();
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleAutoCompleteSync = useCallback(async () => {
    await loadData();
    notifyNotificationsUpdated();
  }, [loadData]);

  useAutoCompleteRefresh(bookings, handleAutoCompleteSync);

  const counts = useMemo(() => {
    const total = bookings.length;
    const confirmed = bookings.filter((b) => b.status === "APPROVED").length;
    const completed = bookings.filter((b) => b.status === "COMPLETED").length;
    const cancelled = bookings.filter((b) => b.status === "CANCELLED").length;
    return { total, confirmed, completed, cancelled };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const q = search.toLowerCase().trim();
    const todayDate = new Date(`${todayKey}T00:00:00+05:30`);
    const last7Start = new Date(todayDate);
    last7Start.setDate(last7Start.getDate() - 6);
    const last7StartKey = toISTDateKey(last7Start);

    const weekEnd = new Date(todayDate);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const weekEndKey = toISTDateKey(weekEnd);
    const monthPrefix = todayKey.slice(0, 7);

    return bookings
      .filter((b) => {
        if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
        if (
          roomFilter !== "ALL" &&
          (b.room?.id || b.roomId) !== roomFilter
        ) {
          return false;
        }

        const bKey = toISTDateKey(b.startAt);
        if (periodFilter === "TODAY" && bKey !== todayKey) return false;
        if (
          periodFilter === "LAST_7" &&
          (bKey < last7StartKey || bKey > todayKey)
        ) {
          return false;
        }
        if (
          periodFilter === "WEEK" &&
          (bKey < todayKey || bKey > weekEndKey)
        ) {
          return false;
        }
        if (periodFilter === "MONTH" && !bKey.startsWith(monthPrefix)) {
          return false;
        }
        if (periodFilter === "CUSTOM") {
          if (customStart && bKey < customStart) return false;
          if (customEnd && bKey > customEnd) return false;
        }

        if (q) {
          const matches =
            b.purpose.toLowerCase().includes(q) ||
            (b.room?.name || "").toLowerCase().includes(q);
          if (!matches) return false;
        }

        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.startAt).getTime() - new Date(a.startAt).getTime()
      );
  }, [
    bookings,
    customEnd,
    customStart,
    periodFilter,
    roomFilter,
    search,
    statusFilter,
    todayKey,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredBookings.length / BOOKINGS_PAGE_SIZE)
  );
  const safePage = Math.min(currentPage, totalPages);

  const paginatedBookings = useMemo(() => {
    const startIdx = (safePage - 1) * BOOKINGS_PAGE_SIZE;
    return filteredBookings.slice(startIdx, startIdx + BOOKINGS_PAGE_SIZE);
  }, [filteredBookings, safePage]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | "ellipsis")[] = [1];
    if (safePage > 3) pages.push("ellipsis");
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p++) pages.push(p);
    if (safePage < totalPages - 2) pages.push("ellipsis");
    pages.push(totalPages);
    return pages;
  }, [safePage, totalPages]);

  const activeFilterCount =
    (statusFilter !== "ALL" ? 1 : 0) +
    (roomFilter !== "ALL" ? 1 : 0) +
    (periodFilter !== "ALL" ? 1 : 0) +
    (search.trim() !== "" ? 1 : 0);

  function resetAllFilters() {
    setStatusFilter("ALL");
    setRoomFilter("ALL");
    setPeriodFilter("ALL");
    setSearch("");
    setCurrentPage(1);
  }

  function openEditModal(booking: Booking) {
    setEditTarget(booking);
    setEditError("");
    setEditForm({
      roomId: booking.room?.id || booking.roomId || rooms[0]?.id || "",
      date: toISTDateKey(booking.startAt),
      startTime: toISTTimeValue(booking.startAt),
      endTime: toISTTimeValue(booking.endAt),
      purpose: booking.purpose,
      attendees: String(booking.attendees),
      description: booking.description || "",
    });
  }

  async function saveBookingEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setEditError("");

    const attendeesNum = Number(editForm.attendees);
    if (!Number.isInteger(attendeesNum) || attendeesNum < 1) {
      setEditError("Attendees must be a whole number (minimum 1).");
      return;
    }

    const startIso = new Date(
      `${editForm.date}T${editForm.startTime}:00+05:30`
    ).toISOString();
    const endIso = new Date(
      `${editForm.date}T${editForm.endTime}:00+05:30`
    ).toISOString();

    setSavingEdit(true);
    try {
      const response = await fetch(`/api/bookings/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          roomId: editForm.roomId,
          purpose: editForm.purpose.trim(),
          description: editForm.description.trim() || null,
          attendees: attendeesNum,
          startAt: startIso,
          endAt: endIso,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update booking.");
      }

      setBookings((prev) =>
        prev.map((b) => (b.id === editTarget.id ? data.booking : b))
      );
      notifyNotificationsUpdated();
      invalidateClientCache();
      showToast({
        type: "success",
        title: "Booking updated",
        description: data.booking.purpose,
      });
      setEditTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Update failed.";
      setEditError(msg);
      showToast({ type: "error", title: "Update failed", description: msg });
    } finally {
      setSavingEdit(false);
    }
  }

  async function confirmCancelBooking() {
    if (!cancelTarget) return;
    setCancelLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/bookings/${cancelTarget.id}/cancel`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          cancellationNote: cancellationNote.trim() || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Cancellation failed.");
      }

      const note = cancellationNote.trim();
      setBookings((prev) =>
        prev.map((b) =>
          b.id === cancelTarget.id
            ? { ...b, status: "CANCELLED", reviewNote: note || b.reviewNote }
            : b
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
      setCancelLoading(false);
    }
  }

  async function confirmCompleteBooking() {
    if (!completeTarget) return;
    setCompleteLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/bookings/${completeTarget.id}/complete`,
        {
          method: "PATCH",
          credentials: "include",
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to complete booking.");
      }

      setBookings((prev) =>
        prev.map((b) =>
          b.id === completeTarget.id ? { ...b, status: "COMPLETED" } : b
        )
      );
      notifyNotificationsUpdated();
      invalidateClientCache();
      showToast({
        type: "success",
        title: "Booking completed",
        description: completeTarget.purpose,
      });
      setCompleteTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Action failed.";
      setError(msg);
      showToast({ type: "error", title: "Action failed", description: msg });
    } finally {
      setCompleteLoading(false);
    }
  }

  const maxDate = (() => {
    const d = new Date();
    d.setDate(d.getDate() + BOOKING_POLICY.maxAdvanceDays);
    return toISTDateKey(d);
  })();

  const rangeStartNum =
    filteredBookings.length === 0 ? 0 : (safePage - 1) * BOOKINGS_PAGE_SIZE + 1;
  const rangeEndNum = Math.min(
    safePage * BOOKINGS_PAGE_SIZE,
    filteredBookings.length
  );

  const columns: DataTableColumn<Booking>[] = [
    {
      key: "sno",
      header: "S.No",
      className: "w-16",
      render: (_b, idx) => (
        <span className="tabular-nums font-medium text-[var(--text-secondary)]">
          {(safePage - 1) * BOOKINGS_PAGE_SIZE + idx + 1}
        </span>
      ),
    },
    {
      key: "room",
      header: "Room",
      render: (b) => {
        const hallProfile = getHallProfile(b.room?.name, b.room?.code);
        return (
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${hallProfile.tagClass}`}
          >
            {b.room?.name || "Hall"}
          </span>
        );
      },
    },
    {
      key: "purpose",
      header: "Purpose",
      render: (b) => (
        <div className="min-w-0 max-w-xs">
          <p className="truncate font-medium text-[var(--text-primary)]">
            {b.purpose}
          </p>
          {b.reviewNote && (
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              Note: {b.reviewNote}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "datetime",
      header: "Date & time",
      render: (b) => (
        <span className="tabular-nums whitespace-nowrap text-[var(--text-secondary)]">
          {formatDateShortIST(b.startAt)} · {formatTimeIST(b.startAt)} –{" "}
          {formatTimeIST(b.endAt)}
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
    {
      key: "actions",
      header: "Actions",
      align: "right",
      className: "w-36",
      render: (booking) => {
        const isActive =
          booking.status === "APPROVED" || booking.status === "PENDING";
        return (
          <div
            className="flex items-center justify-end gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDetailBooking(booking)}
              title="View details"
              aria-label={`View details for ${booking.purpose}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {isActive && (
              <>
                <button
                  type="button"
                  onClick={() => openEditModal(booking)}
                  title="Edit booking"
                  aria-label={`Edit ${booking.purpose}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                {booking.status === "APPROVED" && (
                  <button
                    type="button"
                    onClick={() => setCompleteTarget(booking)}
                    title="Mark completed"
                    aria-label={`Mark ${booking.purpose} completed`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success-text)] transition hover:opacity-90"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setCancelTarget(booking);
                    setCancellationNote("");
                  }}
                  title="Cancel booking"
                  aria-label={`Cancel ${booking.purpose}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)] transition hover:opacity-90"
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <PageHeader
        title="All Bookings"
        description="Filter bookings by period, edit booking details or times, mark sessions completed, or cancel."
        actions={
          <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            <span>Book a Hall</span>
          </Link>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total bookings" value={counts.total} icon={ClipboardList} />
        <StatCard
          label="Confirmed"
          value={counts.confirmed}
          icon={CalendarCheck}
          tone="primary"
        />
        <StatCard
          label="Completed"
          value={counts.completed}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard label="Cancelled" value={counts.cancelled} icon={Ban} />
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger-text)]"
        >
          {error}
        </div>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Booking records
            </h2>
            <p className="mt-0.5 tabular-nums text-xs text-[var(--text-secondary)]">
              {filteredBookings.length} of {bookings.length} booking
              {bookings.length === 1 ? "" : "s"} · Sorted by booking date
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={filteredBookings.length === 0}
              onClick={() => {
                exportBookingsToCsv(filteredBookings);
                showToast({
                  type: "success",
                  title: "CSV exported",
                  description: `${filteredBookings.length} booking${
                    filteredBookings.length === 1 ? "" : "s"
                  } downloaded.`,
                });
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              disabled={filteredBookings.length === 0}
              onClick={() => {
                const periodLabel =
                  PERIOD_OPTIONS.find((p) => p.key === periodFilter)?.label ||
                  "All time";
                const statusLabel =
                  STATUS_TABS.find((s) => s.key === statusFilter)?.label ||
                  "All statuses";
                exportBookingsToPdf(
                  filteredBookings,
                  `${periodLabel} · ${statusLabel}`
                );
                showToast({
                  type: "success",
                  title: "PDF exported",
                  description: `${filteredBookings.length} booking${
                    filteredBookings.length === 1 ? "" : "s"
                  } downloaded.`,
                });
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] disabled:opacity-45"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setShowFilters((prev) => !prev)}
              aria-expanded={showFilters}
              aria-label="Toggle booking filters"
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition ${
                showFilters || activeFilterCount > 0
                  ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="tabular-nums inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[10px] font-semibold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="rf-card overflow-hidden">
          {showFilters && (
            <div className="space-y-3 border-b border-[var(--border)] bg-[var(--surface-elevated)]/40 px-4 py-3">
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
                <div className="relative sm:col-span-2 lg:col-span-4">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search bookings"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search hall or purpose..."
                    className="rf-input h-9 min-h-0 pl-9 text-xs"
                  />
                </div>

                <div className="lg:col-span-3">
                  <select
                    aria-label="Filter bookings by period"
                    value={periodFilter}
                    onChange={(e) => {
                      setPeriodFilter(e.target.value as PeriodFilter);
                      setCurrentPage(1);
                    }}
                    className="rf-select h-9 min-h-0 text-xs"
                  >
                    {PERIOD_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <select
                    aria-label="Filter bookings by room"
                    value={roomFilter}
                    onChange={(e) => {
                      setRoomFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="rf-select h-9 min-h-0 text-xs"
                  >
                    <option value="ALL">All rooms</option>
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 lg:col-span-3">
                  <select
                    aria-label="Filter bookings by status"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="rf-select h-9 min-h-0 flex-1 text-xs"
                  >
                    {STATUS_TABS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>

              {periodFilter === "CUSTOM" && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Date range:
                  </span>
                  <input
                    id="customFrom"
                    aria-label="Custom range start date"
                    type="date"
                    value={customStart}
                    onChange={(e) => {
                      setCustomStart(e.target.value);
                      setCurrentPage(1);
                    }}
                    style={{
                      minHeight: "34px",
                      height: "34px",
                      width: "auto",
                    }}
                    className="rf-input tabular-nums text-xs"
                  />
                  <span className="text-xs text-[var(--text-secondary)]">
                    to
                  </span>
                  <input
                    id="customTo"
                    aria-label="Custom range end date"
                    type="date"
                    value={customEnd}
                    onChange={(e) => {
                      setCustomEnd(e.target.value);
                      setCurrentPage(1);
                    }}
                    style={{
                      minHeight: "34px",
                      height: "34px",
                      width: "auto",
                    }}
                    className="rf-input tabular-nums text-xs"
                  />
                </div>
              )}
            </div>
          )}

          {loading ? (
            <div className="p-4">
              <LoadingSkeleton rows={5} />
            </div>
          ) : (
            <>
              <DataTable
                embedded
                columns={columns}
                data={paginatedBookings}
                rowKey={(b) => b.id}
                onRowClick={(b) => setDetailBooking(b)}
                emptyState={
                  <EmptyState
                    icon={ClipboardList}
                    title={
                      activeFilterCount > 0
                        ? "No bookings match your filters"
                        : "No bookings recorded yet"
                    }
                    description={
                      activeFilterCount > 0
                        ? "Adjust or reset your filters to view matching booking records."
                        : "Create your first hall booking to see it listed here."
                    }
                    action={
                      activeFilterCount > 0 ? (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="rf-btn rf-btn-secondary"
                        >
                          Reset filters
                        </button>
                      ) : (
                        <Link
                          href="/dashboard/book"
                          className="rf-btn rf-btn-primary"
                        >
                          Book a Hall
                        </Link>
                      )
                    }
                  />
                }
              />

              {filteredBookings.length > 0 && (
                <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface-elevated)]/60 px-4 py-3 sm:flex-row">
                  <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                    Showing{" "}
                    <span className="font-semibold text-[var(--text-primary)]">
                      {rangeStartNum}–{rangeEndNum}
                    </span>{" "}
                    of{" "}
                    <span className="font-semibold text-[var(--text-primary)]">
                      {filteredBookings.length}
                    </span>{" "}
                    bookings
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-elevated)] disabled:opacity-45"
                    >
                      <ChevronLeft
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      <span>Prev</span>
                    </button>

                    {pageNumbers.map((item, idx) =>
                      item === "ellipsis" ? (
                        <span
                          key={`ellipsis-${idx}`}
                          className="px-1.5 text-xs text-[var(--text-secondary)]"
                        >
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setCurrentPage(item)}
                          aria-current={item === safePage ? "page" : undefined}
                          className={`tabular-nums inline-flex h-8 min-w-[32px] items-center justify-center rounded-md border px-2 text-xs font-medium transition ${
                            item === safePage
                              ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                              : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {item}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-elevated)] disabled:opacity-45"
                    >
                      <span>Next</span>
                      <ChevronRight
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Edit Booking Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !savingEdit && setEditTarget(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between border-b border-[var(--border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Edit booking
              </h2>
              <button
                type="button"
                onClick={() => !savingEdit && setEditTarget(null)}
                aria-label="Close edit modal"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {editError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] p-3 text-xs text-[var(--danger-text)]"
              >
                {editError}
              </div>
            )}

            <form onSubmit={saveBookingEdit} className="space-y-4">
              <div>
                <label htmlFor="editPurpose" className="rf-label">
                  Purpose <span className="text-[var(--danger-text)]">*</span>
                </label>
                <input
                  id="editPurpose"
                  required
                  maxLength={200}
                  value={editForm.purpose}
                  onChange={(e) =>
                    setEditForm({ ...editForm, purpose: e.target.value })
                  }
                  className="rf-input"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="editRoom" className="rf-label">
                    Room
                  </label>
                  <select
                    id="editRoom"
                    value={editForm.roomId}
                    onChange={(e) =>
                      setEditForm({ ...editForm, roomId: e.target.value })
                    }
                    className="rf-select"
                  >
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.capacity} seats)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="editAttendees" className="rf-label">
                    Attendees{" "}
                    <span className="text-[var(--danger-text)]">*</span>
                  </label>
                  <input
                    id="editAttendees"
                    type="number"
                    required
                    min={1}
                    value={editForm.attendees}
                    onChange={(e) =>
                      setEditForm({ ...editForm, attendees: e.target.value })
                    }
                    className="rf-input tabular-nums"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="editDate" className="rf-label">
                    Date
                  </label>
                  <input
                    id="editDate"
                    type="date"
                    required
                    min={todayKey}
                    max={maxDate}
                    value={editForm.date}
                    onChange={(e) =>
                      setEditForm({ ...editForm, date: e.target.value })
                    }
                    className="rf-input tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="editStart" className="rf-label">
                    Start (IST)
                  </label>
                  <ClockTimePicker
                    id="editStart"
                    title="Select start time"
                    ariaLabel="Select booking start time"
                    value={editForm.startTime}
                    minTime="09:00"
                    maxTime="17:30"
                    onChange={(nextStart) => {
                      const nextEnd =
                        editForm.endTime <= nextStart
                          ? minutesToTimeStr(
                              Math.min(
                                18 * 60,
                                timeStrToMinutes(nextStart) + 60
                              )
                            )
                          : editForm.endTime;
                      setEditForm({
                        ...editForm,
                        startTime: nextStart,
                        endTime: nextEnd,
                      });
                    }}
                  />
                </div>

                <div>
                  <label htmlFor="editEnd" className="rf-label">
                    End (IST)
                  </label>
                  <ClockTimePicker
                    id="editEnd"
                    title="Select end time"
                    ariaLabel="Select booking end time"
                    value={editForm.endTime}
                    minTime={minutesToTimeStr(
                      Math.min(18 * 60, timeStrToMinutes(editForm.startTime) + 30)
                    )}
                    maxTime="18:00"
                    onChange={(nextEnd) =>
                      setEditForm({ ...editForm, endTime: nextEnd })
                    }
                  />
                </div>
              </div>

              <div>
                <label htmlFor="editNotes" className="rf-label">
                  Notes (optional)
                </label>
                <textarea
                  id="editNotes"
                  rows={3}
                  maxLength={2000}
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm({ ...editForm, description: e.target.value })
                  }
                  className="rf-textarea"
                />
              </div>

              <div className="flex gap-2.5 border-t border-[var(--border)] pt-4">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditTarget(null)}
                  className="rf-btn rf-btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rf-btn rf-btn-primary flex-1"
                >
                  {savingEdit ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
        loading={cancelLoading}
        onConfirm={confirmCancelBooking}
        onCancel={() => {
          if (!cancelLoading) {
            setCancelTarget(null);
            setCancellationNote("");
          }
        }}
      >
        <div>
          <label htmlFor="cancelNoteInput" className="rf-label">
            Reason for cancellation (optional)
          </label>
          <textarea
            id="cancelNoteInput"
            value={cancellationNote}
            onChange={(e) => setCancellationNote(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="Optional note..."
            className="rf-textarea"
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={completeTarget !== null}
        title="Mark booking completed"
        description={
          completeTarget
            ? `Mark "${completeTarget.purpose}" as completed?`
            : ""
        }
        confirmLabel="Mark completed"
        loading={completeLoading}
        onConfirm={confirmCompleteBooking}
        onCancel={() => {
          if (!completeLoading) setCompleteTarget(null);
        }}
      />

      <BookingDetailsDrawer
        booking={detailBooking}
        onClose={() => setDetailBooking(null)}
        footer={
          detailBooking &&
          (detailBooking.status === "APPROVED" ||
            detailBooking.status === "PENDING") ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = detailBooking;
                  setDetailBooking(null);
                  openEditModal(target);
                }}
                className="rf-btn rf-btn-secondary flex-1"
              >
                Edit booking
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = detailBooking;
                  setDetailBooking(null);
                  setCancelTarget(target);
                  setCancellationNote("");
                }}
                className="rf-btn rf-btn-danger flex-1"
              >
                Cancel
              </button>
            </div>
          ) : undefined
        }
      />
    </div>
  );
}
