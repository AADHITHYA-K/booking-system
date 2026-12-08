import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { UUID_REGEX } from "@/lib/booking-policy";
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ roomId: string }>;
};

export async function PATCH(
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
    const body = await request.json();

    const name =
      typeof body.name === "string" ? body.name.trim() : "";
    const code =
      typeof body.code === "string"
        ? body.code.trim().toUpperCase()
        : "";
    const capacity = body.capacity;
    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : null;
    const location =
      typeof body.location === "string"
        ? body.location.trim()
        : null;

    if (!name || !code) {
      return NextResponse.json(
        {
          success: false,
          message: "Room name and code are required",
        },
        { status: 400 }
      );
    }

    if (
      typeof capacity !== "number" ||
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 10000
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Capacity must be an integer between 1 and 10000",
        },
        { status: 400 }
      );
    }

    if (description && description.length > 1000) {
      return NextResponse.json(
        {
          success: false,
          message: "Description cannot exceed 1000 characters",
        },
        { status: 400 }
      );
    }

    if (location && location.length > 200) {
      return NextResponse.json(
        {
          success: false,
          message: "Location cannot exceed 200 characters",
        },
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

    const duplicateRoom = await prisma.room.findFirst({
      where: {
        OR: [{ name }, { code }],
        NOT: { id: roomId },
      },
    });

    if (duplicateRoom) {
      return NextResponse.json(
        {
          success: false,
          message: "Another room already uses this name or code",
        },
        { status: 409 }
      );
    }

    const updatedRoom = await prisma.$transaction(async (tx) => {
      const room = await tx.room.update({
        where: { id: roomId },
        data: {
          name,
          code,
          description,
          capacity,
          location,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "ROOM_UPDATED",
          actorId: auth.user.id,
          details: {
            roomId,
            previous: {
              name: existingRoom.name,
              code: existingRoom.code,
              capacity: existingRoom.capacity,
              location: existingRoom.location,
              description: existingRoom.description,
            },
            updated: {
              name,
              code,
              capacity,
              location,
              description,
            },
          },
        },
      });

      return room;
    });

    return NextResponse.json({
      success: true,
      message: "Room updated successfully",
      room: updatedRoom,
    });
  } catch (error) {
    console.error("Room update failed:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update room" },
      { status: 500 }
    );
  }
}

export async function DELETE(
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
      include: {
        _count: {
          select: { bookings: true },
        },
      },
    });

    if (!existingRoom) {
      return NextResponse.json(
        { success: false, message: "Room not found" },
        { status: 404 }
      );
    }

    if (existingRoom._count.bookings > 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Cannot delete this room because it has existing booking records. Deactivate it instead to preserve history.",
        },
        { status: 409 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.room.delete({
        where: { id: roomId },
      });

      await tx.auditLog.create({
        data: {
          action: "ROOM_DEACTIVATED",
          actorId: auth.user.id,
          details: {
            roomId,
            name: existingRoom.name,
            code: existingRoom.code,
            operation: "DELETED",
          },
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: "Room deleted successfully",
    });
  } catch (error) {
    console.error("Room deletion failed:", error);

    return NextResponse.json(
      { success: false, message: "Failed to delete room" },
      { status: 500 }
    );
  }
}