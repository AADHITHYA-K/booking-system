import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { UUID_REGEX } from "@/lib/booking-policy";

// Copy the exact requireRole import from src/app/api/rooms/route.ts

type RouteContext = {
  params: Promise<{ roomId: string }>;
};

export async function POST(
  _request: Request,
  context: RouteContext
) {
  const auth = await requireRole(["ADMIN"]);

  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, message: auth.message },
      { status: auth.status }
    );
  }

  try {
    const { roomId } = await context.params;

    if (!UUID_REGEX.test(roomId)) {
      return NextResponse.json(
        { success: false, message: "Invalid room ID format" },
        { status: 400 }
      );
    }

    const existingRoom = await prisma.room.findUnique({
      where: { id: roomId },
    });

    if (!existingRoom) {
      return NextResponse.json(
        { success: false, message: "Room not found" },
        { status: 404 }
      );
    }

    if (existingRoom.isActive) {
      return NextResponse.json(
        { success: false, message: "Room is already active" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const room = await tx.room.update({
        where: { id: roomId },
        data: { isActive: true },
      });

      await tx.auditLog.create({
        data: {
          action: "ROOM_UPDATED",
          actorId: auth.user.id,
          details: {
            roomId,
            name: existingRoom.name,
            code: existingRoom.code,
            operation: "REACTIVATED",
          },
        },
      });

      return room;
    });

    return NextResponse.json({
      success: true,
      message: "Room reactivated successfully",
      room: result,
    });
  } catch (error) {
    console.error("Room reactivation failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to reactivate room",
      },
      { status: 500 }
    );
  }
}
