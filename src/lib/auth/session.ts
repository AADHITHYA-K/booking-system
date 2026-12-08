import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyToken } from "@/lib/auth/jwt";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "FACULTY" | "SUPERVISOR" | "ADMIN";
  isActive: boolean;
};

const USER_CACHE_TTL_MS = 60_000;

const globalForSession = globalThis as unknown as {
  rfSessionUserCache?: Map<string, { user: SessionUser; expiresAt: number }>;
};

function getSessionUserCache() {
  if (!globalForSession.rfSessionUserCache) {
    globalForSession.rfSessionUserCache = new Map();
  }
  return globalForSession.rfSessionUserCache;
}

export function invalidateSessionUserCache(userId?: string) {
  const cache = getSessionUserCache();
  if (userId) {
    cache.delete(userId);
  } else {
    cache.clear();
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("auth_token")?.value;

  if (!token) {
    return null;
  }

  const payload = await verifyToken(token);

  if (!payload?.sub) {
    return null;
  }

  const cache = getSessionUserCache();
  const now = Date.now();
  const cached = cache.get(payload.sub);
  if (cached && cached.expiresAt > now) {
    return cached.user.isActive ? cached.user : null;
  }

  const user = await prisma.user.findUnique({
    where: {
      id: payload.sub,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    cache.delete(payload.sub);
    return null;
  }

  cache.set(payload.sub, {
    user,
    expiresAt: now + USER_CACHE_TTL_MS,
  });

  return user;
}

export async function requireRole(
  allowedRoles: ("STUDENT" | "FACULTY" | "SUPERVISOR" | "ADMIN")[]
) {
  const user = await getCurrentUser();

  if (!user) {
    return {
      authorized: false as const,
      status: 401,
      message: "Authentication required",
    };
  }

  if (!allowedRoles.includes(user.role)) {
    return {
      authorized: false as const,
      status: 403,
      message: "You do not have permission to access this resource",
    };
  }

  return {
    authorized: true as const,
    user,
  };
}
