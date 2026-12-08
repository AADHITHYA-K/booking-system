"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { formatDateLongIST, formatTimeIST } from "@/lib/ui-config";

export type DrawerBooking = {
  id: string;
  purpose: string;
  description?: string | null;
  status: string;
  startAt: string;
  endAt: string;
  attendees: number;
  reviewNote?: string | null;
  isOwnBooking?: boolean;
  room?: {
    id?: string;
    name: string;
    code?: string;
    location?: string | null;
  };
  requester?: {
    id?: string;
    name?: string;
    email?: string;
    role?: string;
  } | null;
  reviewer?: {
    name?: string;
    email?: string;
  } | null;
};

export function BookingDetailsDrawer({
  booking,
  onClose,
  subtitle = "Booking details",
  showRequester = false,
  children,
  footer,
}: {
  booking: DrawerBooking | null;
  onClose: () => void;
  subtitle?: string;
  showRequester?: boolean;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!booking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [booking, onClose]);

  if (!booking) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-booking-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-(--border) bg-(--surface) p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-(--border) pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-(--primary)">
                {booking.room?.name || subtitle}
              </p>
              {booking.isOwnBooking && (
                <span className="rounded bg-(--primary-soft) px-1.5 py-0.5 text-[10px] font-semibold text-(--primary)">
                  Your booking
                </span>
              )}
            </div>
            <h2
              id="drawer-booking-title"
              className="mt-1 truncate text-lg font-semibold text-(--text-primary)"
            >
              {booking.purpose}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-(--border) text-(--text-secondary) hover:bg-(--surface-elevated) hover:text-(--text-primary)"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 flex-1 space-y-5">
          <dl className="space-y-3 rounded-lg border border-(--border) bg-(--surface-elevated) p-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-(--text-secondary)">Status</dt>
              <dd>
                <StatusBadge status={booking.status} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-(--text-secondary)">Space</dt>
              <dd className="font-medium text-(--text-primary)">
                {booking.room?.name || "Hall"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-(--text-secondary)">Date</dt>
              <dd className="font-medium text-(--text-primary)">
                {formatDateLongIST(booking.startAt)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-(--text-secondary)">Time</dt>
              <dd className="tabular-nums font-medium text-(--text-primary)">
                {formatTimeIST(booking.startAt)} –{" "}
                {formatTimeIST(booking.endAt)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-(--text-secondary)">Attendees</dt>
              <dd className="tabular-nums font-medium text-(--text-primary)">
                {booking.attendees}
              </dd>
            </div>
            {showRequester && booking.requester?.name && (
              <div className="flex items-center justify-between gap-4 border-t border-(--border) pt-3">
                <dt className="text-(--text-secondary)">Requested by</dt>
                <dd className="text-right">
                  <p className="font-medium text-(--text-primary)">
                    {booking.requester.name}
                  </p>
                  {booking.requester.email && (
                    <p className="text-xs text-(--text-secondary)">
                      {booking.requester.email}
                    </p>
                  )}
                </dd>
              </div>
            )}
            {booking.description && (
              <div className="border-t border-(--border) pt-3">
                <dt className="text-xs font-medium text-(--text-secondary)">
                  Description
                </dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm text-(--text-primary)">
                  {booking.description}
                </dd>
              </div>
            )}
            {booking.reviewNote && (
              <div className="border-t border-(--border) pt-3">
                <dt className="text-xs font-medium text-(--text-secondary)">
                  {booking.status === "CANCELLED"
                    ? "Cancellation note"
                    : "Review note"}
                </dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm text-(--text-primary)">
                  {booking.reviewNote}
                </dd>
              </div>
            )}
          </dl>

          {children}
        </div>

        {footer && (
          <div className="mt-6 border-t border-(--border) pt-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
