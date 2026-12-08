import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { AuditAction, BookingStatus } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import {
  UUID_REGEX,
  formatBookingDateIST,
  formatBookingTimeRangeIST,
} from "@/lib/booking-policy";
import { sendBookingNotification } from "@/lib/notifications";
import {
  autoCompleteExpiredBookings,
  invalidateAutoCompleteCache,
} from "@/lib/booking-lifecycle";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(_request: Request, context: RouteContext) {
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

  try {
    const { id } = await context.params;

    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid booking ID format" },
        { status: 400 }
      );
    }

    await autoCompleteExpiredBookings();

    const booking = await prisma.booking.findUnique({
      where: { id },
      include: {
        room: true,
        requester: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (!booking) {
      return NextResponse.json(
        { success: false, message: "Booking not found" },
        { status: 404 }
      );
    }

    if (booking.status === BookingStatus.COMPLETED) {
      return NextResponse.json({
        success: true,
        message: "Booking already completed",
        booking,
      });
    }

    if (booking.status !== BookingStatus.APPROVED) {
      return NextResponse.json(
        {
          success: false,
          message: "Only confirmed bookings can be marked completed",
        },
        { status: 409 }
      );
    }

    const completedAt = new Date();

    const completedBooking = await prisma.$transaction(async (tx) => {
      const updatedBooking = await tx.booking.update({
        where: { id },
        data: {
          status: BookingStatus.COMPLETED,
          completedAt,
        },
        include: {
          room: true,
          requester: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          action: AuditAction.BOOKING_COMPLETED,
          actorId: auth.user.id,
          bookingId: id,
          details: {
            previousStatus: booking.status,
            newStatus: BookingStatus.COMPLETED,
            completedAt: completedAt.toISOString(),
          },
        },
      });

      return updatedBooking;
    });

    invalidateAutoCompleteCache();

    try {
      await sendBookingNotification({
        recipientEmail: auth.user.email,
        recipientId: auth.user.id,
        bookingId: completedBooking.id,
        subject: `Booking Completed · ${completedBooking.room.name}`,
        message: `${completedBooking.purpose} (${formatBookingDateIST(
          completedBooking.startAt
        )}, ${formatBookingTimeRangeIST(
          completedBooking.startAt,
          completedBooking.endAt
        )}) marked completed.`,
      });
    } catch (notificationError) {
      console.error("Completion notification failed:", notificationError);
    }

    return NextResponse.json({
      success: true,
      message: "Booking marked as completed",
      booking: completedBooking,
    });
  } catch (error) {
    console.error("Booking completion failed:", error);

    return NextResponse.json(
      { success: false, message: "Failed to complete booking" },
      { status: 500 }
    );
  }
}
