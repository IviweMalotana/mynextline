import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";
import { db } from "./db";

const SESSION_COOKIE = "sales_assist_session";
const secret = new TextEncoder().encode(env.AUTH_SECRET);

export interface SessionPayload {
  userId: string;
  email: string;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSession(payload: SessionPayload): Promise<void> {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);

  // The desktop app runs the production server over http://127.0.0.1, where a
  // Secure cookie would never be stored. Normal web deployments keep Secure on.
  const secureCookie =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === "true"
      : process.env.NODE_ENV === "production";

  cookies().set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function destroySession(): void {
  cookies().delete(SESSION_COOKIE);
}

async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    if (typeof payload.userId !== "string" || typeof payload.email !== "string") {
      return null;
    }
    return { userId: payload.userId, email: payload.email };
  } catch {
    return null;
  }
}

export async function readSession(): Promise<SessionPayload | null> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  return token ? verifySessionToken(token) : null;
}

/**
 * Route handlers can be called by the browser (cookie) or by the Chrome
 * extension (bearer token). The token is the same signed JWT, so the rest of
 * the auth path is unchanged.
 */
export async function readSessionFromRequest(req: Request): Promise<SessionPayload | null> {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) {
    return verifySessionToken(header.slice(7).trim());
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

async function getCurrentUserForSession(
  session: SessionPayload | null
): Promise<CurrentUser | null> {
  if (!session) return null;

  const user = await db.user.findUnique({
    where: { id: session.userId },
    include: { memberships: { include: { company: true }, take: 1 } },
  });
  if (!user || user.memberships.length === 0) return null;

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
