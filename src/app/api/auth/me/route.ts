
import { getCurrentUser } from "@/lib/auth/session";
import { NextResponse } from "next/server";

export async function GET() {
  const user = await getCurrentUser();

  try {
    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Authentication required",
        },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Failed to retrieve current user:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve user information",
      },
      { status: 500 }
    );
  }
}
