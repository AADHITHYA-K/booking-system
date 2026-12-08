
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { NextResponse } from "next/server";

const allowedRoles = ["STUDENT", "FACULTY", "SUPERVISOR", "ADMIN"] as const;

export async function PATCH() {
  const auth = await requireRole([...allowedRoles]);

  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, message: auth.message },
      { status: auth.status }
    );
  }

  try {
    const result = await prisma.notification.updateMany({
      where: {
        recipientId: auth.user.id,
        isRead: false,
      },
      data: {
        isRead: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: "All notifications marked as read",
      updatedCount: result.count,
    });
  } catch (error) {
    console.error("Mark all notifications as read error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update notifications" },
      { status: 500 }
    );
  }
}
