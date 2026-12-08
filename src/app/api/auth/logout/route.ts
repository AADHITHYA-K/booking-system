
import { NextResponse } from "next/server";
import { getCurrentUser, invalidateSessionUserCache } from "@/lib/auth/session";

export async function POST() {
  const user = await getCurrentUser().catch(() => null);
  if (user) {
    invalidateSessionUserCache(user.id);
  }

  const response = NextResponse.json({
    success: true,
    message: "Logged out successfully",
  });

  response.cookies.set("auth_token", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: new Date(0),
  });

  return response;
}
