import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { Prisma, UserRole } from "@/generated/prisma/client";
import { NextResponse } from "next/server";

const VALID_ROLES = ["STUDENT", "FACULTY", "SUPERVISOR", "ADMIN"];

export async function GET(request: Request) {
  // Admin-only access
  const auth = await requireRole(["ADMIN"]);

  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, message: auth.message },
      { status: auth.status }
    );
  }

  try {

    const { searchParams } = new URL(request.url);

    // Search
    const search = searchParams.get("search")?.trim() || "";

    // Role filter
    const role = searchParams.get("role");

    if (role && !VALID_ROLES.includes(role)) {
      return NextResponse.json(
        { success: false, message: "Invalid user role" },
        { status: 400 }
      );
    }

    // Active status filter
    const status = searchParams.get("status");

    if (status && !["active", "inactive"].includes(status)) {
      return NextResponse.json(
        { success: false, message: "Invalid user status" },
        { status: 400 }
      );
    }

    // Pagination
    const page = Math.max(
      1,
      Number.parseInt(searchParams.get("page") || "1", 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(
        1,
        Number.parseInt(searchParams.get("limit") || "20", 10) || 20
      )
    );

    const skip = (page - 1) * limit;

    // Build query filters
    const where: Prisma.UserWhereInput = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
      ];
    }

    if (role) {
      where.role = role as UserRole;
    }

    if (status) {
      where.isActive = status === "active";
    }

    // Fetch users and count simultaneously
    const [users, totalUsers, activeUsers, inactiveUsers] =
      await Promise.all([
        prisma.user.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
            _count: {
              select: {
                bookings: true,
                reviewedBookings: true,
              },
            },
          },
        }),

        prisma.user.count({ where }),

        prisma.user.count({
          where: {
            isActive: true,
          },
        }),

        prisma.user.count({
          where: {
            isActive: false,
          },
        }),
      ]);

    return NextResponse.json({
      success: true,
      count: users.length,
      totalUsers,
      activeUsers,
      inactiveUsers,
      page,
      limit,
      totalPages: Math.ceil(totalUsers / limit),
      users,
    });
  } catch (error) {
    console.error("Admin users GET error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch users" },
      { status: 500 }
    );
  }
}
