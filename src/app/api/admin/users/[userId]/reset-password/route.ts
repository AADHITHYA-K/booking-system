
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { UserRole, AuditAction } from "@/generated/prisma/client";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { UUID_REGEX } from "@/lib/booking-policy";

type RouteContext = {
  params: Promise<{ userId: string }>;
};

export async function POST(
  request: Request,
  context: RouteContext
) {
  try {
    const auth = await requireRole([UserRole.ADMIN]);

    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.message },
        { status: auth.status }
      );
    }

    const { userId } = await context.params;

    if (!userId || !UUID_REGEX.test(userId)) {
      return NextResponse.json(
        { success: false, message: "Invalid user ID format." },
        { status: 400 }
      );
    }

    // Prevent resetting the administrator's own password
    if (userId === auth.user.id) {
      return NextResponse.json(
        {
          success: false,
          message: "You cannot reset your own password through this endpoint.",
        },
        { status: 403 }
      );
    }

    let body: { password?: unknown };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const password = body.password;

    if (typeof password !== "string") {
      return NextResponse.json(
        { success: false, message: "Password must be a string." },
        { status: 400 }
      );
    }

    if (password.length < 8 || password.length > 128) {
      return NextResponse.json(
        {
          success: false,
          message: "Password must be between 8 and 128 characters.",
        },
        { status: 400 }
      );
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });

    if (!targetUser) {
      return NextResponse.json(
        { success: false, message: "User not found." },
        { status: 404 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash },
      });

      await tx.auditLog.create({
        data: {
          actorId: auth.user.id,
          action: AuditAction.USER_UPDATED,
          details: {
            operation: "ADMIN_PASSWORD_RESET",
            targetUserId: targetUser.id,
            targetUserEmail: targetUser.email,
            targetUserRole: targetUser.role,
            performedBy: auth.user.id,
            resetAt: new Date().toISOString(),
          },
        },
      });
    });

    return NextResponse.json(
      {
        success: true,
        message: "Password reset successfully.",
        user: {
          id: targetUser.id,
          name: targetUser.name,
          email: targetUser.email,
          role: targetUser.role,
        },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Internal server error." },
      { status: 500 }
    );
  }
}
