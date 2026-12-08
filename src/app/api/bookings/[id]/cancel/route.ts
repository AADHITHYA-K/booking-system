import { prisma } from "@/lib/prisma";
import { BookingStatus, AuditAction } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { sendBookingNotification } from "@/lib/notifications";
import {
  autoCompleteExpiredBookings,
  invalidateAutoCompleteCache,
} from "@/lib/booking-lifecycle";
import {
  UUID_REGEX,
  formatBookingDateIST,
  formatBookingTimeRangeIST,
} from "@/lib/booking-policy";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireRole(["ADMIN"]);

    if (!auth.authorized) {
      return NextResponse.json(
        {
          success: false,
          message: auth.message,
        },
        { status: auth.status }
      );
    }

    const operatorId = auth.user.id;
    const { id } = await context.params;

    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid booking ID format",
        },
        { status: 400 }
      );
    }

    let body: unknown = {};
    try {
      const text = await request.text();
      if (text.trim()) {
        body = JSON.parse(text);
      }
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid JSON request body",
        },
        { status: 400 }
      );
    }

    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json(
        {
          success: false,
          message: "Request body must be a valid JSON object",
        },
        { status: 400 }
      );
    }

    const rawCancellationNote = (body as { cancellationNote?: unknown })
      .cancellationNote;

    if (
      rawCancellationNote !== undefined &&
      rawCancellationNote !== null &&
      (typeof rawCancellationNote !== "string" ||
        rawCancellationNote.length > 1000)
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Cancellation note must be a string with a maximum of 1000 characters",
        },
        { status: 400 }
      );
    }

    const cancellationNote =
      typeof rawCancellationNote === "string"
        ? rawCancellationNote.trim() || null
        : null;

    await autoCompleteExpiredBookings();

    const booking = await prisma.booking.findUnique({
      where: { id },
    });

    if (!booking) {
      return NextResponse.json(
        {
          success: false,
          message: "Booking not found",
        },
        { status: 404 }
      );
    }

    if (
      booking.status !== BookingStatus.PENDING &&
      booking.status !== BookingStatus.APPROVED
    ) {
      return NextResponse.json(
        {
          success: false,
          message: `Booking cannot be cancelled because its status is ${booking.status}`,
        },
        { status: 409 }
      );
    }

    const now = new Date();

    const updatedBooking = await prisma.$transaction(async (tx) => {
      const updated = await tx.booking.update({
        where: { id },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: now,
          reviewNote: cancellationNote || booking.reviewNote,
        },
        include: {
          room: true,
          requester: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          action: AuditAction.BOOKING_CANCELLED,
          actorId: operatorId,
          bookingId: booking.id,
          details: {
            previousStatus: booking.status,
            newStatus: BookingStatus.CANCELLED,
            cancellationNote: cancellationNote || null,
          },
        },
      });

      return updated;
    });

    invalidateAutoCompleteCache();

    try {
      await sendBookingNotification({
        recipientEmail: auth.user.email,
        recipientId: auth.user.id,
        bookingId: updatedBooking.id,
        subject: `Booking Cancelled · ${updatedBooking.room.name}`,
        message: `${updatedBooking.purpose} (${formatBookingDateIST(
          updatedBooking.startAt
        )}, ${formatBookingTimeRangeIST(
          updatedBooking.startAt,
          updatedBooking.endAt
        )}) in ${updatedBooking.room.name} was cancelled.`,
      });
    } catch (notificationError) {
      console.error("Cancellation notification failed:", notificationError);
    }

    return NextResponse.json({
      success: true,
      message: "Booking cancelled successfully",
      booking: updatedBooking,
    });
  } catch (error) {
    console.error("Booking cancellation failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to cancel booking",
      },
      { status: 500 }
    );
  }
}
