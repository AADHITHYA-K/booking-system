"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  CalendarCheck,
  CalendarPlus,
  ClipboardList,
  Clock,
  Search,
} from "lucide-react";
import { useDashboardUser } from "@/components/dashboard-shell";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { FilterBar } from "@/components/ui/FilterBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { BookingDetailsDrawer } from "@/components/ui/BookingDetailsDrawer";
import { StatusBadge } from "@/components/status-badge";
import { ConfirmDialog } from "@/components/confirm-modal";
import {
  formatDateShortIST,
  formatTimeIST,
  getHallProfile,
} from "@/lib/ui-config";

type Room = {
  id: string;
  name: string;
  code: string;
  location?: string | null;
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
  room?: Room;
  reviewer?: { name?: string; email?: string } | null;
};

const FILTER_OPTIONS = [
  { key: "ALL", label: "All" },
  { key: "UPCOMING", label: "Upcoming" },
  { key: "PENDING", label: "Awaiting approval" },
  { key: "APPROVED", label: "Confirmed" },
  { key: "HISTORY", label: "Booking history" },
] as const;

type FilterTab = (typeof FILTER_OPTIONS)[number]["key"];

export default function MyBookingsClient() {
  const user = useDashboardUser();
  const { showToast } = useToast();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filter, setFilter] = useState<FilterTab>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [nowMs] = useState(() => Date.now());

  const [detailBooking, setDetailBooking] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancellationNote, setCancellationNote] = useState("");
  const [cancelLoading, setCancelLoading] = useState(false);

  const loadBookings = useCallback(async () => {
    if (!user) return;
    try {
      const response = await fetch(
        `/api/bookings?requesterId=${encodeURIComponent(user.id)}`,
        { credentials: "include" },
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load bookings.");
      }
      setError("");
      setBookings(data.bookings || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load bookings.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      if (active) await loadBookings();
    })();
    return () => {
      active = false;
    };
  }, [user, loadBookings]);

  const counts = useMemo(() => {
    const total = bookings.length;
    const pending = bookings.filter((b) => b.status === "PENDING").length;
    const approved = bookings.filter((b) => b.status === "APPROVED").length;
    const cancelled = bookings.filter((b) => b.status === "CANCELLED").length;
    return { total, pending, approved, cancelled };
  }, [bookings]);

  const sortedFilteredBookings = useMemo(() => {
    const q = search.toLowerCase().trim();
    const filtered = bookings.filter((b) => {
      const t = new Date(b.startAt).getTime();
      const isHistorical =
        b.status === "COMPLETED" ||
        b.status === "CANCELLED" ||
        b.status === "REJECTED" ||
        t < nowMs;

      const matchesFilter =
        filter === "ALL" ||
        (filter === "UPCOMING" &&
          t >= nowMs &&
          (b.status === "PENDING" || b.status === "APPROVED")) ||
        (filter === "HISTORY" && isHistorical) ||
        b.status === filter;

      const matchesSearch =
        !q ||
        b.purpose.toLowerCase().includes(q) ||
        b.room?.name?.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q);

      return matchesFilter && matchesSearch;
    });

    return [...filtered].sort((a, b) => {
      const aTime = new Date(a.startAt).getTime();
      const bTime = new Date(b.startAt).getTime();
      const aUpcoming =
        aTime >= nowMs && a.status !== "CANCELLED" && a.status !== "REJECTED";
      const bUpcoming =
        bTime >= nowMs && b.status !== "CANCELLED" && b.status !== "REJECTED";
      if (aUpcoming && !bUpcoming) return -1;
      if (!aUpcoming && bUpcoming) return 1;
      if (aUpcoming && bUpcoming) return aTime - bTime;
      return bTime - aTime;
    });
  }, [bookings, filter, nowMs, search]);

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
            : b,
        ),
      );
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
      showToast({
        type: "error",
        title: "Cancellation failed",
        description: msg,
      });
    } finally {
      setCancelLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <PageHeader
        title="My bookings"
        description="Track upcoming hall reservations, pending requests, and historical bookings."
        actions={
          <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            <span>Book room</span>
          </Link>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total bookings"
          value={counts.total}
          icon={ClipboardList}
        />
        <StatCard
          label="Pending approval"
          value={counts.pending}
          icon={Clock}
          tone={counts.pending > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Approved"
          value={counts.approved}
          icon={CalendarCheck}
          tone="success"
        />
        <StatCard label="Cancelled" value={counts.cancelled} icon={Ban} />
      </section>

      <FilterBar>
        <div className="flex flex-wrap gap-1.5">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setFilter(opt.key)}
              className={`h-8 rounded-lg border px-3 text-xs font-medium transition ${
                filter === opt.key
                  ? "border-(--primary) bg-(--primary) text-white"
                  : "border-(--border) bg-(--surface-elevated) text-(--text-secondary) hover:text-(--text-primary)"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64 padding-right-2">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--text-secondary) padding-left-2 padding-right-5"
            aria-hidden="true"
          />
          <input
            aria-label="Search bookings"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hall or purpose..."
            className="rf-input pl-9 padding-right-2 w-full"
          />
        </div>
      </FilterBar>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-(--danger-border) bg-(--danger-bg) p-4 text-sm text-(--danger-text)"
        >
          {error}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : sortedFilteredBookings.length === 0 ? (
        <div className="rf-card">
          <EmptyState
            icon={ClipboardList}
            title="No matching bookings"
            description={
              search || filter !== "ALL"
                ? "Try clearing your search or switching status filters."
                : "You have not submitted any room booking requests yet."
            }
            action={
              <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
                Book room
              </Link>
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {sortedFilteredBookings.map((booking) => {
            const canCancel =
              booking.status === "PENDING" || booking.status === "APPROVED";
            const hallProfile = getHallProfile(
              booking.room?.name,
              booking.room?.code,
            );

            return (
              <article
                key={booking.id}
                className="rf-card overflow-hidden p-5 transition hover:border-(--border-strong)"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-medium ${hallProfile.tagClass}`}
                      >
                        {booking.room?.name || "Hall"}
                      </span>
                      <StatusBadge status={booking.status} />
                    </div>

                    <h2 className="truncate text-base font-semibold text-(--text-primary)">
                      {booking.purpose}
                    </h2>

                    <p className="tabular-nums text-xs text-(--text-secondary)">
                      {formatDateShortIST(booking.startAt)} ·{" "}
                      {formatTimeIST(booking.startAt)} –{" "}
                      {formatTimeIST(booking.endAt)} · {booking.attendees}{" "}
                      attendees
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailBooking(booking)}
                      className="rf-btn rf-btn-secondary"
                    >
                      View details
                    </button>
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => {
                          setCancelTarget(booking);
                          setCancellationNote("");
                        }}
                        className="rf-btn rf-btn-danger"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                {booking.reviewNote && (
                  <div className="mt-4 rounded-lg border border-(--border) bg-(--surface-elevated) px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-(--text-secondary)">
                      {booking.status === "CANCELLED"
                        ? "Cancellation note: "
                        : "Review note: "}
                    </span>
                    <span className="text-(--text-primary)">
                      {booking.reviewNote}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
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
            placeholder="Share a brief reason if helpful..."
            className="rf-textarea"
          />
        </div>
      </ConfirmDialog>

      <BookingDetailsDrawer
        booking={
          detailBooking ? { ...detailBooking, isOwnBooking: true } : null
        }
        onClose={() => setDetailBooking(null)}
        footer={
          detailBooking &&
          (detailBooking.status === "PENDING" ||
            detailBooking.status === "APPROVED") ? (
            <button
              type="button"
              onClick={() => {
                const target = detailBooking;
                setDetailBooking(null);
                setCancelTarget(target);
                setCancellationNote("");
              }}
              className="rf-btn rf-btn-danger w-full"
            >
              Cancel this booking
            </button>
          ) : undefined
        }
      />
    </div>
  );
}
