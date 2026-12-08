import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { Prisma } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { UUID_REGEX } from "@/lib/booking-policy";

type RouteContext = {
  params: Promise<{ userId: string }>;
};

export async function GET(
  request: Request,
  context: RouteContext
) {
  // Admin-only access
  const auth = await requireRole(["ADMIN"]);

  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, message: auth.message },
      { status: auth.status }
    );
  }

  try {
    const { userId } = await context.params;

    if (!userId || !UUID_REGEX.test(userId)) {
      return NextResponse.json(
        { success: false, message: "Invalid user ID format" },
        { status: 400 }
      );
    }

    // Fetch user details
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,

        bookings: {
          orderBy: {
            createdAt: "desc",
          },
          take: 10,
          select: {
            id: true,
            purpose: true,
            description: true,
            attendees: true,
            startAt: true,
            endAt: true,
            status: true,
            reviewNote: true,
            createdAt: true,

            room: {
              select: {
                id: true,
                name: true,
                code: true,
              },
            },

            reviewer: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },

        _count: {
          select: {
            bookings: true,
            reviewedBookings: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, message: "User not found" },
        { status: 404 }
      );
    }

    // Booking status statistics
    const bookingStats = await prisma.booking.groupBy({
      by: ["status"],
      where: {
        requesterId: userId,
      },
      _count: {
        status: true,
      },
    });

    const stats = {
      total: user._count.bookings,
      pending: 0,
      approved: 0,
      rejected: 0,
      cancelled: 0,
      completed: 0,
    };

    for (const item of bookingStats) {
      switch (item.status) {
        case "PENDING":
          stats.pending = item._count.status;
          break;
        case "APPROVED":
          stats.approved = item._count.status;
          break;
        case "REJECTED":
          stats.rejected = item._count.status;
          break;
        case "CANCELLED":
          stats.cancelled = item._count.status;
          break;
        case "COMPLETED":
          stats.completed = item._count.status;
          break;
      }
    }

    return NextResponse.json({
      success: true,
      user,
      bookingStats: stats,
    });
  } catch (error) {
    console.error("Admin user details GET error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch user details" },
      { status: 500 }
    );
  }
}
export async function PATCH(
  request: Request,
  context: RouteContext
) {
  try {
    // Admin-only access
    const auth = await requireRole(["ADMIN"]);

    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.message },
        { status: auth.status }
      );
    }

    const { userId } = await context.params;

    if (!userId || !UUID_REGEX.test(userId)) {
      return NextResponse.json(
        { success: false, message: "Invalid user ID format" },
        { status: 400 }
      );
    }

    const body = await request.json();

    const allowedFields = ["name", "email", "role", "isActive"];

    const suppliedFields = Object.keys(body);

    if (
      suppliedFields.length === 0 ||
      suppliedFields.some((field) => !allowedFields.includes(field))
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid update fields" },
        { status: 400 }
      );
    }

    // Fetch existing user
    const existingUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (!existingUser) {
      return NextResponse.json(
        { success: false, message: "User not found" },
        { status: 404 }
      );
    }

    // Validate name
    if (body.name !== undefined) {
      if (
        typeof body.name !== "string" ||
        body.name.trim().length < 2 ||
        body.name.trim().length > 100
      ) {
        return NextResponse.json(
          { success: false, message: "Name must be between 2 and 100 characters" },
          { status: 400 }
        );
      }
    }

    // Validate email
    if (body.email !== undefined) {
      if (
        typeof body.email !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid email address" },
          { status: 400 }
        );
      }
    }

    // Validate role
    const validRoles = ["STUDENT", "FACULTY", "SUPERVISOR", "ADMIN"];

    if (
      body.role !== undefined &&
      !validRoles.includes(body.role)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid user role" },
        { status: 400 }
      );
    }

    // Validate active status
    if (
      body.isActive !== undefined &&
      typeof body.isActive !== "boolean"
    ) {
      return NextResponse.json(
        { success: false, message: "isActive must be a boolean" },
        { status: 400 }
      );
    }

    // Prevent administrator from modifying their own access
    if (auth.user.id === userId) {
      if (
        body.role !== undefined &&
        body.role !== existingUser.role
      ) {
        return NextResponse.json(
          { success: false, message: "You cannot change your own role" },
          { status: 403 }
        );
      }

      if (
        body.isActive !== undefined &&
        body.isActive !== existingUser.isActive
      ) {
        return NextResponse.json(
          { success: false, message: "You cannot change your own active status" },
          { status: 403 }
        );
      }
    }

    // Normalize values
    const updateData: Prisma.UserUpdateInput = {};
    let normalizedEmail: string | undefined;

    if (body.name !== undefined) {
      updateData.name = body.name.trim();
    }

    if (body.email !== undefined) {
      normalizedEmail = body.email.trim().toLowerCase();
      updateData.email = normalizedEmail;
    }

    if (body.role !== undefined) {
      updateData.role = body.role;
    }

    if (body.isActive !== undefined) {
      updateData.isActive = body.isActive;
    }

    // Check duplicate email
    if (normalizedEmail) {
      const duplicateEmail = await prisma.user.findFirst({
        where: {
          email: normalizedEmail,
          id: { not: userId },
        },
      });

      if (duplicateEmail) {
        return NextResponse.json(
          { success: false, message: "Email is already in use" },
          { status: 409 }
        );
      }
    }

    // Transaction: user update + audit log
    const updatedUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: updateData,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "USER_UPDATED",
          actorId: auth.user.id,
          details: {
            operation: "ADMIN_USER_UPDATE",
            targetUserId: userId,
            before: existingUser,
            after: user,
          },
        },
      });

      return user;
    });

    return NextResponse.json({
      success: true,
      message: "User updated successfully",
      user: updatedUser,
    });
  } catch (error: unknown) {
    console.error("Admin user PATCH error:", error);

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { success: false, message: "Email is already in use" },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to update user" },
      { status: 500 }
    );
  }
}