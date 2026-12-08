
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const rooms = await prisma.room.findMany({
      where: {
        isActive: true,
      },
      orderBy: {
        name: "asc",
      },
    });

    return NextResponse.json({
      success: true,
      count: rooms.length,
      rooms,
    });
  } catch (error) {
    console.error("Failed to fetch rooms:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve rooms",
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

    let body;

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

    const { name, code, description, capacity, location } = body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 100 ||
      typeof code !== "string" ||
      !code.trim() ||
      code.trim().length > 30 ||
      typeof capacity !== "number" ||
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 10000 ||
      (description !== undefined &&
        description !== null &&
        typeof description !== "string") ||
      (typeof description === "string" &&
        description.length > 1000) ||
      (location !== undefined &&
        location !== null &&
        typeof location !== "string") ||
      (typeof location === "string" &&
        location.length > 200)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid room input",
        },
        { status: 400 }
      );
    }

    const normalizedName = name.trim();
    const normalizedCode = code.trim().toUpperCase();

    const existingRoom = await prisma.room.findFirst({
      where: {
        OR: [
          { name: normalizedName },
          { code: normalizedCode },
        ],
      },
    });

    if (existingRoom) {
      return NextResponse.json(
        {
          success: false,
          message: "Room name or code already exists",
        },
        { status: 409 }
      );
    }

    const room = await prisma.$transaction(async (tx) => {
      const createdRoom = await tx.room.create({
        data: {
          name: normalizedName,
          code: normalizedCode,
          description: description?.trim() || null,
          capacity,
          location: location?.trim() || null,
          isActive: true,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "ROOM_CREATED",
          actorId: auth.user.id,
          details: {
            roomId: createdRoom.id,
            name: createdRoom.name,
            code: createdRoom.code,
            capacity: createdRoom.capacity,
            location: createdRoom.location,
          },
        },
      });

      return createdRoom;
    });

    return NextResponse.json(
      {
        success: true,
        message: "Room created successfully",
        room,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Room creation failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create room",
      },
      { status: 500 }
    );
  }
}
