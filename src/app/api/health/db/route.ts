
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const roomCount = await prisma.room.count();

    return NextResponse.json({
      status: "healthy",
      database: "connected",
      rooms: roomCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Database health check failed:", error);

    return NextResponse.json(
      {
        status: "unhealthy",
        database: "disconnected",
      },
      { status: 500 }
    );
  }
}
