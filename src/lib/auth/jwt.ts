import { SignJWT, jwtVerify } from "jose";

const secret = process.env.JWT_SECRET;

if (!secret || new TextEncoder().encode(secret).length < 32) {
  throw new Error("JWT_SECRET must be at least 32 bytes long");
}

const secretKey = new TextEncoder().encode(secret);

const JWT_ISSUER = "booking-system";
const JWT_AUDIENCE = "booking-system-users";

export async function createToken(payload: {
  userId: string;
  role: string;
}) {
  return new SignJWT({
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(secretKey);
}

export async function verifyToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    if (
      typeof payload.sub !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}