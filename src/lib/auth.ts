import { cookies } from "next/headers";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";
import { db } from "./db";

const SESSION_COOKIE = "whatsmynextline_session";
const ISSUER = "whatsmynextline";
const WEB_AUDIENCE = "whatsmynextline:web";
const EXTENSION_AUDIENCE = "whatsmynextline:extension";
const EXTENSION_TTL = "2h";

/**
 * The signing key is checked on use. In production a missing or short secret is
 * a fatal configuration error, never a public default. In development a fixed
 * value keeps `npm run dev` working without an .env.
 */
function signingKey(): Uint8Array {
  const value = env.AUTH_SECRET;
  if (value.length >= 32) return new TextEncoder().encode(value);
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_SECRET must be at least 32 characters. Set it in the environment before starting."
    );
  }
  return new TextEncoder().encode("dev-only-insecure-secret-set-AUTH_SECRET");
}

/** Called by instrumentation at boot so a bad secret fails before serving. */
export function assertAuthSecret(): void {
  if (process.env.NODE_ENV !== "production") return;
  if (env.AUTH_SECRET.length < 32) {
    throw new Error(
      "AUTH_SECRET is missing or shorter than 32 characters. Refusing to start."
    );
  }
}

export interface SessionPayload {
  userId: string;
  email: string;
  /** Session version at issue time; a mismatch means the token is revoked. */
  v: number;
}

export async function hashPassword(password: string): Promise<string> {
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password is too long.");
  }
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** A fresh reset token. Only the hash is persisted. */
export function createResetToken(): { token: string; hash: string } {
  const token = crypto.randomBytes(32).toString("base64url");
  return { token, hash: resetTokenHash(token) };
}

export function resetTokenHash(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSession(payload: { userId: string; email: string }): Promise<void> {
  const user = await db.user.findUnique({
    where: { id: payload.userId },
    select: { sessionVersion: true },
  });

  const token = await new SignJWT({
    userId: payload.userId,
    email: payload.email,
    v: user?.sessionVersion ?? 0,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(WEB_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(signingKey());

  // The desktop app runs the production server over http://127.0.0.1, where a
  // Secure cookie would never be stored. Normal web deployments keep Secure on.
  const secureCookie =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === "true"
      : process.env.NODE_ENV === "production";

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/**
 * Sign out everywhere: bump the version so every web session and extension
 * token for this user stops verifying. The cookie is cleared too.
 */
export async function revokeSessions(userId: string): Promise<void> {
  await db.user.update({
    where: { id: userId },
    data: { sessionVersion: { increment: 1 } },
  });
  await destroySession();
}

async function verifyToken(
  token: string,
  audience: string
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, signingKey(), {
      issuer: ISSUER,
      audience,
    });
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.v !== "number"
    ) {
      return null;
    }
    return { userId: payload.userId, email: payload.email, v: payload.v };
  } catch {
    return null;
  }
}

export async function readSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  return token ? verifyToken(token, WEB_AUDIENCE) : null;
}

/**
 * A short-lived token for the Chrome extension. It is a different audience from
 * the web session, so a stolen cookie token cannot be replayed as a bearer
 * token, and it expires in two hours.
 */
export async function createExtensionToken(
  userId: string
): Promise<{ token: string; expiresIn: number } | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, sessionVersion: true },
  });
  if (!user) return null;

  const token = await new SignJWT({
    userId,
    email: user.email,
    v: user.sessionVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(EXTENSION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(EXTENSION_TTL)
    .sign(signingKey());

  return { token, expiresIn: 60 * 60 * 2 };
}

export async function readSessionFromRequest(req: Request): Promise<SessionPayload | null> {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) {
    return verifyToken(header.slice(7).trim(), EXTENSION_AUDIENCE);
  }
  return readSession();
}

/**
 * The extension cannot send the SameSite cookie cross-site, so it reads the
 * cookie itself and exchanges it here. Only the web audience is accepted, and
 * the result is a short-lived extension token.
 */
export async function readWebSessionFromRequest(
  req: Request
): Promise<SessionPayload | null> {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) {
    return verifyToken(header.slice(7).trim(), WEB_AUDIENCE);
  }
  return readSession();
}

export interface CurrentUser {
  id: string;
  email: string;
  name: string | null;
  companyId: string;
  companyName: string;
  companySlug: string;
}

export async function getCurrentUserForSession(
  session: SessionPayload | null
): Promise<CurrentUser | null> {
  if (!session) return null;

  const user = await db.user.findUnique({
    where: { id: session.userId },
    include: { memberships: { include: { company: true }, take: 1 } },
  });
  if (!user || user.memberships.length === 0) return null;
  if (user.sessionVersion !== session.v) return null;

  const membership = user.memberships[0];
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    companyId: membership.companyId,
    companyName: membership.company.name,
    companySlug: membership.company.slug,
  };
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  return getCurrentUserForSession(await readSession());
}

export async function getCurrentUserFromRequest(
  req: Request
): Promise<CurrentUser | null> {
  return getCurrentUserForSession(await readSessionFromRequest(req));
}
