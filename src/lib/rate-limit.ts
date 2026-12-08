import { prisma } from "@/lib/prisma";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export async function checkLoginRateLimit(
  key: string,
  maxAttempts = MAX_ATTEMPTS,
) {  const records = await prisma.$queryRaw<
    { attempts: number; windowStart: Date }[]
  >`
    INSERT INTO "RateLimit" ("key", "attempts", "windowStart")
    VALUES (${key}, 1, NOW())
    ON CONFLICT ("key")
    DO UPDATE SET
      "attempts" = CASE
        WHEN "RateLimit"."windowStart" <= NOW() - (${WINDOW_MS} * INTERVAL '1 millisecond')
        THEN 1
        ELSE "RateLimit"."attempts" + 1
      END,
      "windowStart" = CASE
        WHEN "RateLimit"."windowStart" <= NOW() - (${WINDOW_MS} * INTERVAL '1 millisecond')
        THEN NOW()
        ELSE "RateLimit"."windowStart"
      END
    RETURNING "attempts", "windowStart";
  `;

  const record = records[0];

  return {
    allowed: record.attempts <= maxAttempts,
    remaining: Math.max(0, maxAttempts - record.attempts),
    resetAt: new Date(record.windowStart.getTime() + WINDOW_MS),
  };
}

export async function resetLoginRateLimit(key: string) {
  await prisma.$executeRaw`
    DELETE FROM "RateLimit"
    WHERE "key" = ${key};
  `;
}

export function getClientIp(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for");

  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();

    if (firstIp) {
      return firstIp;
    }
  }

  return request.headers.get("x-real-ip")?.trim() || "unknown";
}