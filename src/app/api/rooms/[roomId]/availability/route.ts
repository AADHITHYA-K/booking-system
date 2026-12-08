import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { UUID_REGEX } from "@/lib/booking-policy";
import { autoCompleteExpiredBookings } from "@/lib/booking-lifecycle";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const auth = await requireRole([
    "STUDENT",
    "FACULTY",
    "SUPERVISOR",
    "ADMIN",
  ]);

  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, message: auth.message },
      { status: auth.status },
    );
  }

  try {
    const { roomId } = await params;

    if (!UUID_REGEX.test(roomId)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid room ID format",
        },
        { status: 400 },
      );
    }
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        {
          success: false,
          message: "Provide a valid date in YYYY-MM-DD format",
        },
        { status: 400 },
      );
    }

    const startOfDay = new Date(`${date}T00:00:00.000Z`);
    const endOfDay = new Date(`${date}T23:59:59.999Z`);

    const room = await prisma.room.findUnique({
      where: {
        id: roomId,
      },
    });

    if (!room || !room.isActive) {
      return NextResponse.json(
        {
          success: false,
          message: "Room not found or inactive",
        },
        { status: 404 },
      );
    }

    await autoCompleteExpiredBookings();

    const bookings = await prisma.booking.findMany({
      where: {
        roomId,
        status: {
          in: ["PENDING", "APPROVED"],
        },
        startAt: {
          lte: endOfDay,
        },
        endAt: {
          gte: startOfDay,
        },
      },
      select: {
        id: true,
        purpose: true,
        startAt: true,
        endAt: true,
        status: true,
      },
      orderBy: {
        startAt: "asc",
      },
    });

    return NextResponse.json({
      success: true,
      room: {
        id: room.id,
        name: room.name,
        capacity: room.capacity,
      },
      date,
      count: bookings.length,
      bookings,
    });
  } catch (error) {
    console.error("Availability check failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to check room availability",
      },
      { status: 500 },
    );
  }
}
