import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { UUID_REGEX } from "@/lib/booking-policy";
import { NextResponse } from "next/server";

// IMPORTANT:
// Copy the requireRole import line from
// src/app/api/rooms/route.ts and use that exact import here.

type RouteContext = {
  params: Promise<{ roomId: string }>;
};

export async function POST(
  request: Request,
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

    if (!existingRoom.isActive) {
      return NextResponse.json(
        { success: false, message: "Room is already inactive" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const room = await tx.room.update({
        where: { id: roomId },
        data: { isActive: false },
      });

      await tx.auditLog.create({
        data: {
          action: "ROOM_DEACTIVATED",
          actorId: auth.user.id,
          details: {
            roomId,
            name: existingRoom.name,
            code: existingRoom.code,
          },
        },
      });

      return room;
    });

    return NextResponse.json({
      success: true,
      message: "Room deactivated successfully",
      room: result,
    });
  } catch (error) {
    console.error("Room deactivation failed:", error);

    return NextResponse.json(
      { success: false, message: "Failed to deactivate room" },
      { status: 500 }
    );
  }
}