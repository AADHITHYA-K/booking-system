import { prisma } from "@/lib/prisma";
import { AuditAction, BookingStatus } from "@/generated/prisma/client";
import {
  formatBookingDateIST,
  formatBookingTimeRangeIST,
} from "@/lib/booking-policy";

const RECENT_NOTIFICATION_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_SKIP_WINDOW_MS = 60 * 1000;

const globalForLifecycle = globalThis as unknown as {
  rfAutoCompleteState?: {
    inFlight: Promise<number> | null;
    nextCheckAfterMs: number;
  };
};

function getState() {
  if (!globalForLifecycle.rfAutoCompleteState) {
    globalForLifecycle.rfAutoCompleteState = {
      inFlight: null,
      nextCheckAfterMs: 0,
    };
  }
  return globalForLifecycle.rfAutoCompleteState;
}

/**
 * Clears cached next-expiry window after any booking mutation so new/updated
 * endAt values are picked up immediately.
 */
export function invalidateAutoCompleteCache() {
  getState().nextCheckAfterMs = 0;
}

async function runAutoCompleteSweep(): Promise<number> {
  const state = getState();
  const now = new Date();

  const expiredBookings = await prisma.booking.findMany({
    where: {
      status: BookingStatus.APPROVED,
      endAt: { lte: now },
    },
    select: {
      id: true,
      purpose: true,
      startAt: true,
      endAt: true,
      requesterId: true,
      room: {
        select: { name: true },
      },
      requester: {
        select: { email: true },
      },
    },
  });

  if (expiredBookings.length === 0) {
    const nextApproved = await prisma.booking.findFirst({
      where: { status: BookingStatus.APPROVED },
      orderBy: { endAt: "asc" },
      select: { endAt: true },
    });
    const untilNext = nextApproved
      ? Math.min(nextApproved.endAt.getTime(), now.getTime() + MAX_SKIP_WINDOW_MS)
      : now.getTime() + MAX_SKIP_WINDOW_MS;
    state.nextCheckAfterMs = untilNext;
    return 0;
  }

  let completedCount = 0;

  for (const booking of expiredBookings) {
    // Atomic compare-and-set so concurrent requests transition each booking once.
    const updated = await prisma.booking.updateMany({
      where: {
        id: booking.id,
        status: BookingStatus.APPROVED,
        endAt: { lte: now },
      },
      data: {
        status: BookingStatus.COMPLETED,
        completedAt: now,
      },
    });

    if (updated.count !== 1) {
      continue;
    }

    completedCount += 1;

    try {
      await prisma.auditLog.create({
        data: {
          action: AuditAction.BOOKING_COMPLETED,
          actorId: booking.requesterId,
          bookingId: booking.id,
          details: {
            automatic: true,
            previousStatus: BookingStatus.APPROVED,
            newStatus: BookingStatus.COMPLETED,
            endedAt: booking.endAt.toISOString(),
            completedAt: now.toISOString(),
          },
        },
      });
    } catch (auditErr) {
      console.error("Failed to record auto-completion audit log:", auditErr);
    }

    const msSinceEnd = now.getTime() - booking.endAt.getTime();
    if (
      booking.requester?.email &&
      msSinceEnd <= RECENT_NOTIFICATION_WINDOW_MS
    ) {
      try {
        await prisma.notification.create({
          data: {
            recipientEmail: booking.requester.email,
            recipientId: booking.requesterId,
            bookingId: booking.id,
            subject: `Booking Completed · ${booking.room?.name || "Hall"}`,
            message: `${booking.purpose} (${formatBookingDateIST(
              booking.startAt
            )}, ${formatBookingTimeRangeIST(
              booking.startAt,
              booking.endAt
            )}) marked completed automatically.`,
            status: "SENT",
            sentAt: now,
          },
        });
      } catch (notifErr) {
        console.error(
          "Failed to create auto-completion notification:",
          notifErr
        );
      }
    }
  }

  state.nextCheckAfterMs = now.getTime() + 5_000;
  return completedCount;
}

/**
 * Transitions confirmed bookings whose endAt has passed to COMPLETED.
 * Deduplicates concurrent calls and skips redundant DB sweeps until the next
 * known expiry timestamp (capped at 60s).
 */
export async function autoCompleteExpiredBookings(): Promise<number> {
  const state = getState();
  if (Date.now() < state.nextCheckAfterMs) {
    return 0;
  }

  if (state.inFlight) {
    return state.inFlight;
  }

  state.inFlight = runAutoCompleteSweep().finally(() => {
    state.inFlight = null;
  });

  return state.inFlight;
}
