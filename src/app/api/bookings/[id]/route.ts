import { prisma } from "@/lib/prisma";
import { AuditAction, BookingStatus } from "@/generated/prisma/client";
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
  validateBookingWindow,
} from "@/lib/booking-policy";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireRole(["ADMIN"]);

  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, message: auth.message },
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: "Request body must be a JSON object" },
        { status: 400 }
      );
    }

    await autoCompleteExpiredBookings();

    const existingBooking = await prisma.booking.findUnique({
      where: { id },
      include: { room: true },
    });

    if (!existingBooking) {
      return NextResponse.json(
        { success: false, message: "Booking not found" },
        { status: 404 }
      );
    }

    if (
      existingBooking.status !== BookingStatus.APPROVED &&
      existingBooking.status !== BookingStatus.PENDING
    ) {
      return NextResponse.json(
        {
          success: false,
          message: `Cannot edit a booking with status ${existingBooking.status}`,
        },
        { status: 409 }
      );
    }

    const data = body as {
      roomId?: unknown;
      purpose?: unknown;
      description?: unknown;
      attendees?: unknown;
      startAt?: unknown;
      endAt?: unknown;
    };

    const nextRoomId =
      typeof data.roomId === "string" && data.roomId.trim()
        ? data.roomId.trim()
        : existingBooking.roomId;

    const nextPurpose =
      typeof data.purpose === "string"
        ? data.purpose.trim()
        : existingBooking.purpose;

    const nextDescription =
      data.description === undefined
        ? existingBooking.description
        : typeof data.description === "string"
        ? data.description.trim() || null
        : null;

    const nextAttendees =
      data.attendees !== undefined
        ? Number(data.attendees)
        : existingBooking.attendees;

    const nextStart =
      typeof data.startAt === "string"
        ? new Date(data.startAt)
        : existingBooking.startAt;

    const nextEnd =
      typeof data.endAt === "string"
        ? new Date(data.endAt)
        : existingBooking.endAt;

    if (
      !UUID_REGEX.test(nextRoomId) ||
      !nextPurpose ||
      nextPurpose.length > 200 ||
      !Number.isInteger(nextAttendees) ||
      nextAttendees < 1 ||
      (nextDescription && nextDescription.length > 2000)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid booking update input" },
        { status: 400 }
      );
    }

    const windowValidation = validateBookingWindow(nextStart, nextEnd);
    if (!windowValidation.valid) {
      return NextResponse.json(
        { success: false, message: windowValidation.message },
        { status: 400 }
      );
    }

    const room = await prisma.room.findUnique({
      where: { id: nextRoomId },
    });

    if (!room || !room.isActive) {
      return NextResponse.json(
        { success: false, message: "Target room not found or inactive" },
        { status: 404 }
      );
    }

    if (nextAttendees > room.capacity) {
      return NextResponse.json(
        {
          success: false,
          message: `Room capacity for ${room.name} is ${room.capacity} seats`,
        },
        { status: 400 }
      );
    }

    const conflict = await prisma.booking.findFirst({
      where: {
        id: { not: id },
        roomId: room.id,
        status: {
          in: [BookingStatus.PENDING, BookingStatus.APPROVED],
        },
        startAt: {
          lt: nextEnd,
        },
        endAt: {
          gt: nextStart,
        },
      },
    });

    if (conflict) {
      return NextResponse.json(
        {
          success: false,
          message: "Updated slot conflicts with another booking",
        },
        { status: 409 }
      );
    }

    const updatedBooking = await prisma.$transaction(async (tx) => {
      const updated = await tx.booking.update({
        where: { id },
        data: {
          roomId: room.id,
          purpose: nextPurpose,
          description: nextDescription,
          attendees: nextAttendees,
          startAt: nextStart,
          endAt: nextEnd,
          status: BookingStatus.APPROVED,
          approvedAt: existingBooking.approvedAt || new Date(),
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
          action: AuditAction.BOOKING_UPDATED,
          actorId: auth.user.id,
          bookingId: id,
          details: {
            previous: {
              roomId: existingBooking.roomId,
              purpose: existingBooking.purpose,
              startAt: existingBooking.startAt.toISOString(),
              endAt: existingBooking.endAt.toISOString(),
              attendees: existingBooking.attendees,
            },
            updated: {
              roomId: room.id,
              purpose: nextPurpose,
              startAt: nextStart.toISOString(),
              endAt: nextEnd.toISOString(),
              attendees: nextAttendees,
            },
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
        subject: `Booking Updated · ${room.name}`,
        message: `${nextPurpose} updated to ${formatBookingDateIST(
          nextStart
        )} (${formatBookingTimeRangeIST(nextStart, nextEnd)}) in ${room.name}.`,
      });
    } catch (notificationError) {
      console.error("Update notification failed:", notificationError);
    }

    return NextResponse.json({
      success: true,
      message: "Booking updated successfully",
      booking: updatedBooking,
    });
  } catch (error) {
    console.error("Booking update failed:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update booking" },
      { status: 500 }
    );
  }
}
