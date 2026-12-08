"use client";

import { useEffect, useRef } from "react";

type TrackableBooking = {
  id: string;
  status: string;
  endAt: string;
};

const MAX_TIMEOUT_MS = 6 * 60 * 60 * 1000;

/**
 * Schedules a one-shot refresh right after the earliest active APPROVED
 * booking crosses its endAt timestamp, and re-syncs when returning to the tab.
 */
export function useAutoCompleteRefresh(
  bookings: TrackableBooking[],
  onRefresh: () => void | Promise<void>
) {
  const onRefreshRef = useRef(onRefresh);
  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  const syncedOverdueIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const now = Date.now();
    const activeApproved = bookings.filter((b) => b.status === "APPROVED");
    if (activeApproved.length === 0) return;

    const overdue = activeApproved.filter(
      (b) =>
        new Date(b.endAt).getTime() <= now &&
        !syncedOverdueIdsRef.current.has(b.id)
    );
    if (overdue.length > 0) {
      overdue.forEach((b) => syncedOverdueIdsRef.current.add(b.id));
      void onRefreshRef.current();
      return;
    }

    let nextEndMs = Infinity;
    for (const b of activeApproved) {
      const endMs = new Date(b.endAt).getTime();
      if (endMs > now && endMs < nextEndMs) {
        nextEndMs = endMs;
      }
    }

    if (!Number.isFinite(nextEndMs)) return;

    const delayMs = Math.min(nextEndMs - now + 1000, MAX_TIMEOUT_MS);
    const timer = setTimeout(() => {
      void onRefreshRef.current();
    }, delayMs);

    return () => clearTimeout(timer);
  }, [bookings]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      const hasExpired = bookings.some(
        (b) =>
          b.status === "APPROVED" && new Date(b.endAt).getTime() <= now
      );
      if (hasExpired) {
        void onRefreshRef.current();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [bookings]);
}
