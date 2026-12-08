import { prisma } from "@/lib/prisma";
import { BookingStatus, Prisma } from "@/generated/prisma/client";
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

function isBookingOverlapError(error: unknown): boolean {
  const seen = new Set<object>();
  const stack: unknown[] = [error];

  while (stack.length > 0) {
    const current = stack.pop();

    if (typeof current === "string") {
      if (current.includes("booking_no_overlap")) {
        return true;
      }
      continue;
    }

    if (!current || typeof current !== "object") {
      continue;
    }

    if (seen.has(current)) {
      continue;
    }

    seen.add(current);

    const obj = current as Record<string, unknown>;

    for (const [, value] of Object.entries(obj)) {
      if (typeof value === "string" && value.includes("booking_no_overlap")) {
        return true;
      }

      if (value && (typeof value === "object" || typeof value === "string")) {
        stack.push(value);
      }
    }
  }

  return false;
}

export async function GET(request: Request) {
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
    const { searchParams } = new URL(request.url);

    const roomId = searchParams.get("roomId");
    const status = searchParams.get("status");
    const start = searchParams.get("start");
    const end = searchParams.get("end");

    if (roomId && !UUID_REGEX.test(roomId)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid ID format",
        },
        { status: 400 }
      );
    }

    const validStatuses = [
      "PENDING",
      "APPROVED",
      "REJECTED",
      "CANCELLED",
      "COMPLETED",
    ];

    if (status && !validStatuses.includes(status)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid booking status",
        },
        { status: 400 }
      );
    }

    const where: Prisma.BookingWhereInput = {};

    if (roomId) {
      where.roomId = roomId;
    }

    if (status) {
      where.status = status as BookingStatus;
    }

    if (start) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) {
        return NextResponse.json(
          { success: false, message: "Invalid start date format (YYYY-MM-DD)" },
          { status: 400 }
        );
      }
      where.endAt = { gt: new Date(`${start}T00:00:00+05:30`) };
    }

    if (end) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) {
        return NextResponse.json(
          { success: false, message: "Invalid end date format (YYYY-MM-DD)" },
          { status: 400 }
        );
      }
      const endExclusive = new Date(`${end}T00:00:00+05:30`);
      endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
      where.startAt = { lt: endExclusive };
    }

    await autoCompleteExpiredBookings();

    const bookings = await prisma.booking.findMany({
      where,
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
      orderBy: {
        startAt: "desc",
      },
    });

    return NextResponse.json({
      success: true,
      count: bookings.length,
      bookings,
    });
  } catch (error) {
    console.error("Failed to fetch bookings:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve bookings",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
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
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid JSON request body",
        },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        {
          success: false,
          message: "Request body must be a valid JSON object",
        },
        { status: 400 }
      );
    }

    const { roomId, purpose, description, attendees, startAt, endAt } = body as {
      roomId?: unknown;
      purpose?: unknown;
      description?: unknown;
      attendees?: unknown;
      startAt?: unknown;
      endAt?: unknown;
    };

    if (
      typeof roomId !== "string" ||
      !UUID_REGEX.test(roomId.trim()) ||
      typeof purpose !== "string" ||
      !purpose.trim() ||
      purpose.trim().length > 200 ||
      typeof attendees !== "number" ||
      !Number.isInteger(attendees) ||
      attendees < 1 ||
      typeof startAt !== "string" ||
      !startAt.trim() ||
      typeof endAt !== "string" ||
      !endAt.trim() ||
      (description !== undefined &&
        description !== null &&
        typeof description !== "string") ||
      (typeof description === "string" && description.length > 2000)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid booking input",
        },
        { status: 400 }
      );
    }

    const startDate = new Date(startAt);
    const endDate = new Date(endAt);

    const windowValidation = validateBookingWindow(startDate, endDate);
    if (!windowValidation.valid) {
      return NextResponse.json(
        {
          success: false,
          message: windowValidation.message,
        },
        { status: 400 }
      );
    }

    const room = await prisma.room.findUnique({
      where: { id: roomId.trim() },
    });

    if (!room || !room.isActive) {
      return NextResponse.json(
        {
          success: false,
          message: "Room not found or inactive",
        },
        { status: 404 }
      );
    }

    if (attendees > room.capacity) {
      return NextResponse.json(
        {
          success: false,
          message: `Room capacity is ${room.capacity}`,
        },
        { status: 400 }
      );
    }

    const conflictingBooking = await prisma.booking.findFirst({
      where: {
        roomId: room.id,
        status: {
          in: [BookingStatus.PENDING, BookingStatus.APPROVED],
        },
        startAt: {
          lt: endDate,
        },
        endAt: {
          gt: startDate,
        },
      },
    });

    if (conflictingBooking) {
      return NextResponse.json(
        {
          success: false,
          message: "This room already has a booking during this time",
        },
        { status: 409 }
      );
    }

    const now = new Date();
    const trimmedPurpose = purpose.trim();
    const trimmedDescription =
      typeof description === "string" && description.trim()
        ? description.trim()
        : null;

    const booking = await prisma.$transaction(async (tx) => {
      const createdBooking = await tx.booking.create({
        data: {
          roomId: room.id,
          requesterId: operatorId,
          reviewerId: operatorId,
          purpose: trimmedPurpose,
          description: trimmedDescription,
          attendees,
          startAt: startDate,
          endAt: endDate,
          status: BookingStatus.APPROVED,
          approvedAt: now,
        },
        include: {
          room: true,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "BOOKING_CREATED",
          actorId: operatorId,
          bookingId: createdBooking.id,
          details: {
            newStatus: "APPROVED",
            purpose: trimmedPurpose,
            roomId: room.id,
            attendees,
          },
        },
      });

      return createdBooking;
    });

    invalidateAutoCompleteCache();

    try {
      await sendBookingNotification({
        recipientEmail: auth.user.email,
        recipientId: auth.user.id,
        bookingId: booking.id,
        subject: `Booking Confirmed · ${room.name}`,
        message: `${trimmedPurpose} confirmed for ${formatBookingDateIST(
          startDate
        )} (${formatBookingTimeRangeIST(startDate, endDate)}) in ${room.name}.`,
      });
    } catch (notificationError) {
      console.error("Booking confirmation notification failed:", notificationError);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Booking confirmed successfully",
        booking,
      },
      { status: 201 }
    );
  } catch (error) {
    if (isBookingOverlapError(error)) {
      return NextResponse.json(
        {
          success: false,
          message: "This room already has a booking during this time",
        },
        { status: 409 }
      );
    }

    console.error("Booking creation failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create booking",
      },
      { status: 500 }
    );
  }
}
