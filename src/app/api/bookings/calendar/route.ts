import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { BookingStatus, Prisma } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { UUID_REGEX } from "@/lib/booking-policy";
import { autoCompleteExpiredBookings } from "@/lib/booking-lifecycle";

export async function GET(request: Request) {
  const auth = await requireRole(["ADMIN"]);

  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, message: auth.message },
      { status: auth.status }
    );
  }

  try {
    const { searchParams } = new URL(request.url);

    const start = searchParams.get("start");
    const end = searchParams.get("end");
    const roomId = searchParams.get("roomId");
    const status = searchParams.get("status");

    if (!start || !end) {
      return NextResponse.json(
        {
          success: false,
          message: "Both start and end dates are required.",
        },
        { status: 400 }
      );
    }

    if (roomId && !UUID_REGEX.test(roomId)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid room ID format.",
        },
        { status: 400 }
      );
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(end)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid date format. Use YYYY-MM-DD.",
        },
        { status: 400 }
      );
    }

    const startDate = new Date(`${start}T00:00:00+05:30`);
    const endDate = new Date(`${end}T00:00:00+05:30`);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid date format. Use YYYY-MM-DD.",
        },
        { status: 400 }
      );
    }

    if (endDate < startDate) {
      return NextResponse.json(
        {
          success: false,
          message: "End date must be on or after start date.",
        },
        { status: 400 }
      );
    }

    endDate.setUTCDate(endDate.getUTCDate() + 1);

    if (
      status &&
      !Object.values(BookingStatus).includes(status as BookingStatus)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid booking status.",
        },
        { status: 400 }
      );
    }

    const where: Prisma.BookingWhereInput = {
      startAt: { lt: endDate },
      endAt: { gt: startDate },
    };

    if (roomId) {
      where.roomId = roomId;
    }

    if (status) {
      where.status = status as BookingStatus;
    }

    await autoCompleteExpiredBookings();

    const bookings = await prisma.booking.findMany({
      where,
      include: {
        room: true,
      },
      orderBy: {
        startAt: "asc",
      },
    });

    return NextResponse.json({
      success: true,
      count: bookings.length,
      filters: {
        start,
        end,
        roomId: roomId || null,
        status: status || null,
      },
      bookings,
    });
  } catch (error) {
    console.error("Calendar API error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve calendar bookings.",
      },
      { status: 500 }
    );
  }
}
