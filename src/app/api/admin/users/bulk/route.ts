
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { UserRole, AuditAction } from "@/generated/prisma/client";
import { NextResponse } from "next/server";

export async function PATCH(request: Request) {
  try {
    const auth = await requireRole([UserRole.ADMIN]);

    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.message },
        { status: auth.status }
      );
    }

    let body: { userIds?: unknown; action?: unknown };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const { userIds, action } = body;

    if (!Array.isArray(userIds)) {
      return NextResponse.json(
        { success: false, message: "userIds must be an array." },
        { status: 400 }
      );
    }

    if (userIds.length === 0) {
      return NextResponse.json(
        { success: false, message: "Select at least one user." },
        { status: 400 }
      );
    }

    if (userIds.length > 50) {
      return NextResponse.json(
        { success: false, message: "Maximum 50 users per request." },
        { status: 400 }
      );
    }

    if (
      !userIds.every(
        (id) => typeof id === "string" && id.trim().length > 0
      )
    ) {
      return NextResponse.json(
        { success: false, message: "All user IDs must be valid strings." },
        { status: 400 }
      );
    }

    if (new Set(userIds).size !== userIds.length) {
      return NextResponse.json(
        { success: false, message: "Duplicate user IDs are not allowed." },
        { status: 400 }
      );
    }

    if (action !== "ACTIVATE" && action !== "DEACTIVATE") {
      return NextResponse.json(
        {
          success: false,
          message: "Action must be ACTIVATE or DEACTIVATE.",
        },
        { status: 400 }
      );
    }

    const targetStatus = action === "ACTIVATE";

    // Prevent admin from deactivating their own account
    if (!targetStatus && userIds.includes(auth.user.id)) {
      return NextResponse.json(
        {
          success: false,
          message: "You cannot deactivate your own account.",
        },
        { status: 403 }
      );
    }

    const users = await prisma.user.findMany({
      where: {
        id: { in: userIds },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (users.length !== userIds.length) {
      return NextResponse.json(
        {
          success: false,
          message: "One or more users do not exist.",
        },
        { status: 404 }
      );
    }

    const changedUsers = users.filter(
      (user) => user.isActive !== targetStatus
    );

    const unchangedUsers = users.filter(
      (user) => user.isActive === targetStatus
    );

    await prisma.$transaction(async (tx) => {
      for (const user of changedUsers) {
        await tx.user.update({
          where: { id: user.id },
          data: { isActive: targetStatus },
        });

        await tx.auditLog.create({
          data: {
            actorId: auth.user.id,
            action: AuditAction.USER_UPDATED,
            details: {
              operation: "ADMIN_BULK_USER_STATUS_UPDATE",
              targetUserId: user.id,
              targetUserEmail: user.email,
              before: {
                isActive: user.isActive,
              },
              after: {
                isActive: targetStatus,
              },
              performedBy: auth.user.id,
              bulkAction: action,
              changedAt: new Date().toISOString(),
            },
          },
        });
      }
    });

    return NextResponse.json(
      {
        success: true,
        message: `Bulk ${action.toLowerCase()} operation completed.`,
        summary: {
          requested: userIds.length,
          changed: changedUsers.length,
          unchanged: unchangedUsers.length,
          action,
        },
        changedUsers: changedUsers.map((user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: targetStatus,
        })),
        unchangedUsers: unchangedUsers.map((user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
        })),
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
