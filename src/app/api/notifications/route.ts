
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { autoCompleteExpiredBookings } from "@/lib/booking-lifecycle";
import { NextResponse } from "next/server";

const allowedRoles = ["STUDENT", "FACULTY", "SUPERVISOR", "ADMIN"] as const;

export async function GET(request: Request) {
  const auth = await requireRole([...allowedRoles]);

  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, message: auth.message },
      { status: auth.status }
    );
  }

  try {
    const { searchParams } = new URL(request.url);

    const limitParam = Number(searchParams.get("limit") ?? 50);
    const limit = Math.min(
      Math.max(Number.isInteger(limitParam) ? limitParam : 50, 1),
      100
    );
    const filter = searchParams.get("filter");

    await autoCompleteExpiredBookings();

    const notifications = await prisma.notification.findMany({
      where: {
        recipientId: auth.user.id,
        ...(filter === "unread"
          ? { isRead: false }
          : filter === "read"
          ? { isRead: true }
          : {}),
      },
      include: {
        booking: {
          select: {
            id: true,
            purpose: true,
            startAt: true,
            endAt: true,
            status: true,
            room: {
              select: {
                name: true,
                code: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: limit,
    });

    const unreadCount = await prisma.notification.count({
      where: {
        recipientId: auth.user.id,
        isRead: false,
      },
    });

    return NextResponse.json({
      success: true,
      count: notifications.length,
      unreadCount,
      notifications,
    });
  } catch (error) {
    console.error("GET notifications error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch notifications" },
      { status: 500 }
    );
  }
}
