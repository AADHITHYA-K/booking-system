
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { UserRole } from "@/generated/prisma/client";
import { NextResponse } from "next/server";

function escapeCsv(value: unknown): string {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  try {
    const auth = await requireRole([UserRole.ADMIN]);

    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.message },
        { status: auth.status }
      );
    }

    const url = new URL(request.url);

    const search = url.searchParams.get("search")?.trim() || "";
    const role = url.searchParams.get("role")?.trim() || "";
    const status = url.searchParams.get("status")?.trim() || "all";

    const validRoles = Object.values(UserRole);

    if (role && !validRoles.includes(role as UserRole)) {
      return NextResponse.json(
        { success: false, message: "Invalid role filter." },
        { status: 400 }
      );
    }

    if (!["all", "active", "inactive"].includes(status)) {
      return NextResponse.json(
        { success: false, message: "Invalid status filter." },
        { status: 400 }
      );
    }

    const users = await prisma.user.findMany({
      where: {
        ...(search
          ? {
              OR: [
                {
                  name: {
                    contains: search,
                    mode: "insensitive",
                  },
                },
                {
                  email: {
                    contains: search,
                    mode: "insensitive",
                  },
                },
              ],
            }
          : {}),
        ...(role ? { role: role as UserRole } : {}),
        ...(status === "active" ? { isActive: true } : {}),
        ...(status === "inactive" ? { isActive: false } : {}),
      },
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
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const headers = [
      "User ID",
      "Name",
      "Email",
      "Role",
      "Account Status",
      "Total Bookings",
      "Created At",
      "Updated At",
    ];

    const rows = users.map((user) => [
      user.id,
      user.name,
      user.email,
      user.role,
      user.isActive ? "Active" : "Inactive",
      user._count.bookings,
      user.createdAt.toISOString(),
      user.updatedAt.toISOString(),
    ]);

    const csv = [
      headers.map(escapeCsv).join(","),
      ...rows.map((row) => row.map(escapeCsv).join(",")),
    ].join("\r\n");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="users-export.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Internal server error." },
      { status: 500 }
    );
  }
}
