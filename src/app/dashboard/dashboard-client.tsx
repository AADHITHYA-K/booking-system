"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Ban,
  Building2,
  CalendarCheck,
  CalendarPlus,
  Clock,
  ClipboardList,
  DoorOpen,
} from "lucide-react";
import { useDashboardUser } from "@/components/dashboard-shell";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { StatusBadge } from "@/components/status-badge";
import { ConfirmDialog } from "@/components/confirm-modal";
import { WeeklyActivityStrip } from "@/components/calendar/WeeklyActivityStrip";
import {
  dateKeyLocal,
  type CalendarBooking,
} from "@/components/calendar/types";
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
  requesterId?: string;
  room?: Room;
  requester?: { name?: string; email?: string };
  createdAt?: string;
};

type AdminSystemStats = {
  totalUsers: number;
  activeUsers: number;
  totalRooms: number;
  activeRooms: number;
  auditCount: number;
};

export default function DashboardClient() {
  const router = useRouter();
  const contextUser = useDashboardUser();
  const { showToast } = useToast();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [calendarBookings, setCalendarBookings] = useState<CalendarBooking[]>(
    []
  );
  const [adminStats, setAdminStats] = useState<AdminSystemStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nowMs] = useState(() => Date.now());

  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancellationNote, setCancellationNote] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const role = contextUser?.role?.toUpperCase() || "STUDENT";
  const isSupervisor = role === "SUPERVISOR" || role === "ADMIN";
  const isAdmin = role === "ADMIN";

  const loadDashboard = useCallback(async () => {
    try {
      const today = new Date();
      const weekEnd = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() + 6
      );
      const calParams = new URLSearchParams({
        start: dateKeyLocal(today),
        end: dateKeyLocal(weekEnd),
      });

      const requests: Promise<Response>[] = [
        fetch("/api/rooms", { credentials: "include" }),
        fetch("/api/bookings", { credentials: "include" }),
        fetch(`/api/bookings/calendar?${calParams.toString()}`, {
          credentials: "include",
        }),
      ];

      if (isAdmin) {
        requests.push(
          fetch("/api/admin/users?limit=1", { credentials: "include" }),
          fetch("/api/rooms/admin", { credentials: "include" }),
          fetch("/api/audit-logs", { credentials: "include" })
        );
      }

      const responses = await Promise.all(requests);
      const [roomResponse, bookingResponse, calendarResponse] = responses;

      if (bookingResponse.status === 401) {
        router.replace("/login");
        return;
      }

      if (!roomResponse.ok || !bookingResponse.ok) {
        throw new Error("Unable to load dashboard data.");
      }

      const roomData = await roomResponse.json();
      const bookingData = await bookingResponse.json();
      const calendarData = calendarResponse.ok
        ? await calendarResponse.json()
        : null;

      setError("");
      setRooms(Array.isArray(roomData.rooms) ? roomData.rooms : []);
      const fetchedBookings: Booking[] = Array.isArray(bookingData.bookings)
        ? bookingData.bookings
        : [];
      setBookings(fetchedBookings);
      setCalendarBookings(
        Array.isArray(calendarData?.bookings)
          ? calendarData.bookings
          : fetchedBookings
      );

      if (isAdmin && responses.length === 6) {
        const [usersRes, adminRoomsRes, auditRes] = responses.slice(3);
        const [usersData, adminRoomsData, auditData] = await Promise.all([
          usersRes.ok ? usersRes.json() : null,
          adminRoomsRes.ok ? adminRoomsRes.json() : null,
          auditRes.ok ? auditRes.json() : null,
        ]);

        const allRooms: Room[] = adminRoomsData?.rooms ?? [];
        const allLogs = auditData?.auditLogs ?? [];

        setAdminStats({
          totalUsers: usersData?.totalUsers ?? 0,
          activeUsers: usersData?.activeUsers ?? 0,
          totalRooms: allRooms.length,
          activeRooms: allRooms.filter((r) => r.isActive !== false).length,
          auditCount: allLogs.length,
        });
      } else {
        setAdminStats(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading the dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin, router]);

  useEffect(() => {
    if (!contextUser) return;
    let active = true;
    void (async () => {
      if (active) await loadDashboard();
    })();
    return () => {
      active = false;
    };
  }, [contextUser, loadDashboard]);

  const bookingCounts = useMemo(() => {
    const total = bookings.length;
    const pending = bookings.filter((b) => b.status === "PENDING").length;
    const approved = bookings.filter((b) => b.status === "APPROVED").length;
    const cancelled = bookings.filter((b) => b.status === "CANCELLED").length;
    return { total, pending, approved, cancelled };
  }, [bookings]);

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

  const recentRequests = useMemo(() => {
    return [...bookings]
      .sort(
        (a, b) =>
          new Date(b.createdAt || b.startAt).getTime() -
          new Date(a.createdAt || a.startAt).getTime()
      )
      .slice(0, 6);
  }, [bookings]);

  const pendingQueue = useMemo(() => {
    return bookings
      .filter((b) => b.status === "PENDING")
      .sort(
        (a, b) =>
          new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
      )
      .slice(0, 4);
  }, [bookings]);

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
      key: "hall",
      header: "Space",
      render: (b) => (
        <span className="font-medium text-(--text-primary)">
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
        <span className="tabular-nums text-(--text-secondary)">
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
        <div className="rf-card border-(--danger-border) p-6">
          <h2 className="text-sm font-semibold text-(--danger-text)">
            Unable to load overview
          </h2>
          <p className="mt-1.5 text-sm text-(--text-secondary)">{error}</p>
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

  const firstName = contextUser?.name?.split(" ")[0] || "User";
  const nextUpcoming = upcomingBookings[0];

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={
          isSupervisor
            ? "Review pending hall requests, monitor space utilization, and oversee daily schedules."
            : "Manage your space reservations, inspect live hall availability, and book rooms."
        }
        actions={
          <>
            <Link href="/dashboard/rooms" className="rf-btn rf-btn-secondary">
              <DoorOpen className="h-4 w-4" aria-hidden="true" />
              <span>Browse rooms</span>
            </Link>
            <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Book room</span>
            </Link>
          </>
        }
      />

      {/* Core Booking KPIs from real database data */}
      <section
        aria-label="Booking metrics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatCard
          label={isSupervisor ? "Total bookings" : "My total bookings"}
          value={bookingCounts.total}
          icon={ClipboardList}
          subtext={`${rooms.length} active halls available`}
        />
        <StatCard
          label="Pending approval"
          value={bookingCounts.pending}
          icon={Clock}
          tone={bookingCounts.pending > 0 ? "warning" : "default"}
          subtext="Awaiting supervisor decision"
        />
        <StatCard
          label="Approved bookings"
          value={bookingCounts.approved}
          icon={CalendarCheck}
          tone="success"
          subtext="Confirmed sessions"
        />
        <StatCard
          label="Cancelled bookings"
          value={bookingCounts.cancelled}
          icon={Ban}
          subtext="Withdrawn requests"
        />
      </section>

      {/* Featured Next Upcoming Booking */}
      <section aria-labelledby="upcoming-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2
            id="upcoming-heading"
            className="text-sm font-semibold text-(--text-primary)"
          >
            Upcoming booking
          </h2>
          {upcomingBookings.length > 1 && (
            <Link
              href="/dashboard/bookings"
              className="inline-flex items-center gap-1 text-xs font-medium text-(--primary) hover:underline"
            >
              <span>View all ({upcomingBookings.length})</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>

        {!nextUpcoming ? (
          <div className="rf-card flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-(--text-primary)">
                No upcoming bookings scheduled
              </p>
              <p className="mt-0.5 text-xs text-(--text-secondary)">
                Check hall availability or submit a new booking request.
              </p>
            </div>
            <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
              Request a hall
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

                <h3 className="text-base font-semibold text-(--text-primary)">
                  {nextUpcoming.purpose}
                </h3>

                <p className="tabular-nums text-xs text-(--text-secondary)">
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
                {nextUpcoming.requesterId === contextUser?.id &&
                  (nextUpcoming.status === "PENDING" ||
                    nextUpcoming.status === "APPROVED") && (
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

      {/* Live 7-Day Schedule & Hall Utilization */}
      <WeeklyActivityStrip rooms={rooms} bookings={calendarBookings} />

      {/* Supervisor / Admin Priority Queue */}
      {isSupervisor && (
        <section className="rf-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-(--border) px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-(--text-primary)">
                Pending approvals
              </h2>
              <p className="mt-0.5 text-xs text-(--text-secondary)">
                Booking requests awaiting supervisor decision
              </p>
            </div>
            <Link
              href="/dashboard/supervisor"
              className="rf-btn rf-btn-primary"
            >
              Review queue ({pendingQueue.length})
            </Link>
          </div>

          {pendingQueue.length === 0 ? (
            <div className="p-6 text-xs text-(--text-secondary)">
              No pending requests require review right now.
            </div>
          ) : (
            <div className="divide-y divide-(--border)">
              {pendingQueue.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-(--text-primary)">
                      {item.room?.name || "Hall"} · {item.purpose}
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs text-(--text-secondary)">
                      {formatDateShortIST(item.startAt)} ·{" "}
                      {formatTimeIST(item.startAt)} –{" "}
                      {formatTimeIST(item.endAt)}
                      {item.requester?.name ? ` · ${item.requester.name}` : ""}
                    </p>
                  </div>
                  <Link
                    href="/dashboard/supervisor"
                    className="rf-btn rf-btn-secondary w-fit"
                  >
                    Inspect
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Admin Infrastructure Snapshot */}
      {isAdmin && adminStats && (
        <section aria-label="System administration overview" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link href="/dashboard/admin-users" className="rf-card rf-card-hover p-5">
            <p className="text-xs font-medium text-(--text-secondary)">
              Active users
            </p>
            <p className="tabular-nums mt-2 text-2xl font-semibold text-(--text-primary)">
              {adminStats.activeUsers}{" "}
              <span className="text-xs font-normal text-(--text-secondary)">
                / {adminStats.totalUsers}
              </span>
            </p>
          </Link>

          <Link href="/dashboard/room-management" className="rf-card rf-card-hover p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-(--text-secondary)">
                Active halls
              </p>
              <Building2 className="h-4 w-4 text-(--text-secondary)" />
            </div>
            <p className="tabular-nums mt-2 text-2xl font-semibold text-(--text-primary)">
              {adminStats.activeRooms}{" "}
              <span className="text-xs font-normal text-(--text-secondary)">
                / {adminStats.totalRooms}
              </span>
            </p>
          </Link>

          <Link href="/dashboard/audit-logs" className="rf-card rf-card-hover p-5">
            <p className="text-xs font-medium text-(--text-secondary)">
              Audit records
            </p>
            <p className="tabular-nums mt-2 text-2xl font-semibold text-(--text-primary)">
              {adminStats.auditCount}
            </p>
          </Link>

          <Link href="/dashboard/reports" className="rf-card rf-card-hover p-5">
            <p className="text-xs font-medium text-(--text-secondary)">
              Booking reports
            </p>
            <p className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-(--primary)">
              <span>View utilization</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </p>
          </Link>
        </section>
      )}

      {/* Recent Activity Table */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-(--text-primary)">
            Recent activity
          </h2>
          <Link
            href={
              isSupervisor ? "/dashboard/supervisor" : "/dashboard/bookings"
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-(--primary) hover:underline"
          >
            <span>View all</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <DataTable
          columns={recentColumns}
          data={recentRequests}
          rowKey={(b) => b.id}
          emptyState={
            <EmptyState
              icon={ClipboardList}
              title="No booking activity yet"
              description="Submit your first room booking request to track status here."
              action={
                <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
                  Book room
                </Link>
              }
            />
          }
        />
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
            placeholder="Reason for cancelling this booking..."
            className="rf-textarea"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
