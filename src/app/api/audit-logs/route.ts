import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { NextResponse } from "next/server";

export async function GET() {
  const auth = await requireRole(["SUPERVISOR", "ADMIN"]);

  if (!auth.authorized) {
    return NextResponse.json(
      {
        success: false,
        message: auth.message,
      },
      { status: auth.status }
    );
  }

  try {

    const auditLogs = await prisma.auditLog.findMany({
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        booking: {
          include: {
            room: true,
            requester: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json({
      success: true,
      count: auditLogs.length,
      auditLogs,
    });
  } catch (error) {
    console.error("Audit log error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve audit logs",
      },
      { status: 500 }
    );
  }
}