import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { createToken } from "@/lib/auth/jwt";
import {
  checkLoginRateLimit,
  resetLoginRateLimit,
  getClientIp,
} from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    let body;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid JSON request body",
        },
        { status: 400 },
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        {
          success: false,
          message: "Request body must be a valid JSON object",
        },
        { status: 400 },
      );
    }

    const { email: rawEmail, password } = body;

    if (
      typeof rawEmail !== "string" ||
      typeof password !== "string" ||
      !rawEmail.trim() ||
      !password
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Email and password are required",
        },
        { status: 400 },
      );
    }

    const email = rawEmail.trim().toLowerCase();

    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length > 128
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid login input",
        },
        { status: 400 },
      );
    }
        const emailRateLimit = await checkLoginRateLimit(`email:${email}`, 5);
    const clientIp = getClientIp(request);
    const ipRateLimit = await checkLoginRateLimit(`ip:${clientIp}`, 30);

    if (!emailRateLimit.allowed || !ipRateLimit.allowed) {
      const resetAt = Math.max(
        emailRateLimit.resetAt.getTime(),
        ipRateLimit.resetAt.getTime(),
      );

      return NextResponse.json(
        {
          success: false,
          message: "Too many login attempts. Please try again later.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(
              Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)),
            ),
          },
        },
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.passwordHash) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid email or password",
        },
        { status: 401 },
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        {
          success: false,
          message: "Account is inactive",
        },
        { status: 403 },
      );
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        {
          success: false,
          message: "Access is restricted to the authorized RoomFlow operator.",
        },
        { status: 403 },
      );
    }

    const passwordValid = await verifyPassword(password, user.passwordHash);

    if (!passwordValid) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid email or password",
        },
        { status: 401 },
      );
    }
    await resetLoginRateLimit(`email:${email}`);
    const token = await createToken({
      userId: user.id,
      role: user.role,
    });

    const response = NextResponse.json({
      success: true,
      message: "Login successful",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

    response.cookies.set("auth_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 8 * 60 * 60,
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Something went wrong during login",
      },
      { status: 500 },
    );
  }
}
